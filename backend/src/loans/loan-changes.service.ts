import {
  Injectable,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database.service';
import { ChargesService } from '../charges/charges.service';
import { TimeService } from '../time/time.service';
import { ecuadorYMD } from '../notifications/fine-utils';
import { fullNameSql } from '../common/member-name';
import { toCents, fromCents, splitCents } from '../common/money';
import { groupDueDate } from '../groups/group-config';

type Loan = {
  id: string;
  group_id: string;
  user_id: string;
  cycle_year: number;
  original_amount: string;
  interest_rate: string;
  term_months: number;
  day: number;
};
type Charge = {
  id: string;
  period: string;
  status: string;
  amount: string;
  paid_amount: string;
  fine_amount: string;
  type: string;
  due_date: Date;
};
type Proposal = {
  months: number;
  total: number;
  interest: number;
  waived: number;
};
function check(ok: unknown): asserts ok {
  if (!ok)
    throw new ConflictException(
      'Cambió el saldo, el plazo o el estado. Actualiza y revisa la solicitud.',
    );
}
export function quoteChange(
  l: Loan,
  rows: Charge[],
  months: number,
  now: Date,
) {
  const { y, m } = ecuadorYMD(now);
  const current = y + '-' + String(m + 1).padStart(2, '0');
  const due = rows.filter((r) => r.status !== 'paid');
  check(
    due.length &&
      rows.every((r) => ['loan_interest', 'loan_capital'].includes(r.type)) &&
      due.every(
        (r) =>
          r.status === 'pending' &&
          !Number(r.paid_amount) &&
          !Number(r.fine_amount) &&
          r.due_date >= now &&
          Number(r.amount) >= 0 &&
          r.period >= current &&
          r.period.startsWith(l.cycle_year + '-'),
      ),
  );
  const caps = due.filter((r) => r.type === 'loan_capital');
  const sum = (items: Charge[]) =>
    items.reduce((s, r) => s + toCents(r.amount), 0);
  const capital = sum(caps);
  check(
    capital > 0 &&
      sum(rows.filter((r) => r.type === 'loan_capital')) ===
        toCents(l.original_amount),
  );
  const waive = due.filter(
    (r) => !months && r.type === 'loan_interest' && r.period > current,
  );
  const pay = due
    .filter((r) => !waive.includes(r) && Number(r.amount) > 0)
    .map((r) => ({ id: r.id, amount: Number(r.amount) }));
  const monthly = toCents(
    (Number(l.original_amount) * Number(l.interest_rate)) / 100,
  );
  const start = Number(caps[0].period.slice(5));
  const period = (i: number) =>
    l.cycle_year + '-' + String(start + i).padStart(2, '0');
  const term = Number(l.term_months) + months - caps.length;
  const schedule: { period: string; capital: number; interest: number }[] = [];
  if (months) {
    check(
      months > caps.length &&
        months <= capital &&
        start >= 1 &&
        start + months <= 13 &&
        term <= 12 &&
        l.day >= 1 &&
        l.day <= 31 &&
        rows.filter((r) => r.type === 'loan_capital').length ===
          Number(l.term_months) &&
        due.length === 2 * caps.length &&
        caps.every(
          (r, i) =>
            r.period === period(i) &&
            due.some(
              (t) =>
                t.period === r.period &&
                t.type === 'loan_interest' &&
                toCents(t.amount) === monthly,
            ),
        ) &&
        !rows.some((r) => r.status === 'paid' && r.period >= period(0)),
    );
    splitCents(capital, months).forEach((amount, i) =>
      schedule.push({ period: period(i), capital: amount, interest: monthly }),
    );
  }
  const interest = months ? monthly * months : sum(due) - capital - sum(waive);
  return {
    current,
    rows,
    day: l.day,
    rate: l.interest_rate,
    term,
    schedule,
    pay,
    waive,
    interest,
    capital,
    total: capital + interest,
    waived: sum(waive),
    extra: capital + interest - sum(due),
  };
}

@Injectable()
export class LoanChangesService {
  constructor(
    private db: DatabaseService,
    private time: TimeService,
    private charges: ChargesService,
  ) {}
  private async transaction<T>(run: (c: PoolClient) => Promise<T>) {
    const c = await this.db.getPool().connect();
    try {
      await c.query('BEGIN');
      const result = await run(c);
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  private async authorized(c: PoolClient, id: string, actor: string) {
    const l = (
      await c.query<Loan>(
        `SELECT l.*,g.cycle_year,coalesce((g.modules_config->'loans'->>'paymentDayOfMonth')::int,15) AS "day"
 FROM loans l JOIN savings_groups g ON g.id=l.group_id JOIN users u ON u.id=l.user_id
 JOIN group_members d ON d.user_id=l.user_id AND d.group_id=g.id
 WHERE l.id=$1 AND coalesce(d.status,'active')='active' AND (u.id=$2 OR u.account_owner_id=$2 OR
 (d.family_head_id=$2 AND EXISTS(SELECT 1 FROM group_members h WHERE h.group_id=g.id AND h.user_id=$2 AND coalesce(h.status,'active')='active' FOR SHARE)))
 FOR UPDATE OF l,g FOR SHARE OF u,d`,
        [id, actor],
      )
    ).rows[0];
    if (!l) throw new ForbiddenException('Revisa la vinculación de la cuenta.');
    return l;
  }
  private async quote(c: PoolClient, l: Loan, months: number, now: Date) {
    check(
      (
        await c.query(
          `SELECT 1 FROM loans WHERE id=$1 AND status IN ('active','approved') AND NOT EXISTS
 (SELECT 1 FROM annual_closeouts WHERE group_id=$2 AND year=$3 AND status='frozen')`,
          [l.id, l.group_id, l.cycle_year],
        )
      ).rowCount,
    );
    const rows = (
      await c.query<Charge>(
        `SELECT id,type,status,period,amount,paid_amount,fine_amount,due_date FROM charges WHERE loan_id=$1 AND group_id=$2 AND user_id=$3 ORDER BY period,id FOR UPDATE`,
        [l.id, l.group_id, l.user_id],
      )
    ).rows;
    const q = quoteChange(l, rows, months, now);
    if (months)
      check(
        !(
          await c.query(
            `SELECT id FROM charges WHERE group_id=$1 AND user_id=$2 AND loan_id IS DISTINCT FROM $3 AND type IN ('loan_capital','loan_interest','loan_payment') AND period=ANY($4::text[]) FOR UPDATE`,
            [l.group_id, l.user_id, l.id, q.schedule.map((r) => r.period)],
          )
        ).rowCount,
      );
    return q;
  }
  member(actor: string, id: string, p?: Proposal) {
    return this.transaction(async (c) => {
      const l = await this.authorized(c, id, actor);
      if (p) {
        const q = await this.quote(c, l, p.months, this.time.now());
        check(
          q.total === p.total &&
            q.interest === p.interest &&
            q.waived === p.waived,
        );
        check(
          (
            await c.query(
              `INSERT INTO loan_changes(group_id,loan_id,user_id,requested_by,months,quote,created_at) VALUES($1,$2,$3,$4,$5,$6,clock_timestamp()) ON CONFLICT DO NOTHING`,
              [l.group_id, id, l.user_id, actor, p.months, q],
            )
          ).rowCount,
        );
      }
      return (
        (
          await c.query<{ status: string; months: number; total: number }>(
            `SELECT status,months,(quote->>'total')::int total FROM loan_changes WHERE loan_id=$1 ORDER BY created_at DESC LIMIT 1`,
            [id],
          )
        ).rows[0] ?? { status: 'none' }
      );
    });
  }
  async queue(group: string) {
    return (
      await this.db
        .getPool()
        .query<{
          id: string;
          status: string;
          months: number;
          name: string;
          requester: string;
          total: number;
          capital: number;
          interest: number;
          extra: number;
          schedule: unknown;
        }>(
          `SELECT x.id,x.status,x.months,${fullNameSql()} AS name,${fullNameSql('a')} AS requester,
 x.quote->'total' AS total,x.quote->'capital' AS capital,x.quote->'interest' AS interest,x.quote->'extra' AS extra,x.quote->'schedule' AS schedule
 FROM loan_changes x JOIN users u ON u.id=x.user_id JOIN users a ON a.id=x.requested_by WHERE x.group_id=$1 AND x.status IN ('pending','approved') ORDER BY x.created_at`,
          [group],
        )
    ).rows;
  }
  decide(
    actor: string,
    group: string,
    d: { id: string; action: string; received?: number },
  ) {
    return this.transaction(async (c) => {
      const x = (
        await c.query<{
          status: string;
          months: number;
          user_id: string;
          loan_id: string;
          requested_by: string;
        }>(
          'SELECT * FROM loan_changes WHERE group_id=$1 AND id=$2 FOR UPDATE',
          [group, d.id],
        )
      ).rows[0];
      check(x && ['pending', 'approved'].includes(x.status));
      if (d.action === 'reject') {
        await c.query(
          "UPDATE loan_changes SET status='rejected',decided_by=$2,decided_at=now() WHERE id=$1",
          [d.id, actor],
        );
        return { status: 'rejected' };
      }
      check(
        actor !== x.requested_by &&
          actor !== x.user_id &&
          (d.action === 'collect'
            ? x.status === 'approved' && !x.months
            : x.status === 'pending'),
      );
      const l = await this.authorized(c, x.loan_id, x.requested_by);
      check(l.group_id === group && l.user_id === x.user_id);
      const now = this.time.now(),
        q = await this.quote(c, l, x.months, now);
      check(
        (
          await c.query(
            'SELECT 1 FROM loan_changes WHERE id=$1 AND quote=$2::jsonb',
            [d.id, q],
          )
        ).rowCount,
      );
      if (d.action === 'collect') {
        check(d.received === q.total);
        const v = await this.charges.applyVoucherWithClient(c, {
          groupId: group,
          expectedMemberId: l.user_id,
          paidAt: now.toISOString(),
          notes: 'Liquidación anticipada ' + d.id,
          charges: q.pay.map((item) => ({
            ...item,
            expectedBaseCents: toCents(item.amount),
            expectedFineCents: 0,
          })),
        });
        await c.query(
          "UPDATE charges SET amount=0,status='paid',interest_waived=true,updated_at=now() WHERE id=ANY($1::uuid[])",
          [q.waive.map((r) => r.id)],
        );
        await c.query(
          "UPDATE loan_changes SET status='settled',collected_by=$2,collected_at=now(),voucher_id=$3 WHERE id=$1",
          [d.id, actor, v.voucherId],
        );
        return { status: 'settled' };
      }
      if (x.months) {
        for (const [i, r] of q.schedule.entries()) {
          for (const type of ['capital', 'interest'] as const) {
            const old = q.rows.find(
              (t) => t.period === r.period && t.type === 'loan_' + type,
            );
            const note =
              (type === 'capital' ? 'Capital ' : 'Interés ') +
              (q.term - x.months + i + 1) +
              '/' +
              q.term +
              ' (R) - Préstamo ' +
              l.id;
            if (old)
              await c.query(
                'UPDATE charges SET amount=$2,notes=$3,updated_at=now() WHERE id=$1',
                [old.id, fromCents(r[type]), note],
              );
            else
              await c.query(
                `INSERT INTO charges(group_id,user_id,loan_id,type,amount,period,due_date,status,notes) VALUES($1,$2,$3,$4,$5,$6,$7,'pending',$8)`,
                [
                  group,
                  l.user_id,
                  l.id,
                  'loan_' + type,
                  fromCents(r[type]),
                  r.period,
                  groupDueDate(
                    l.cycle_year,
                    Number(r.period.slice(5)) - 1,
                    l.day,
                  ),
                  note,
                ],
              );
          }
        }
        await c.query(
          'UPDATE loans SET term_months=$2,updated_at=now() WHERE id=$1',
          [l.id, q.term],
        );
      }
      const status = x.months ? 'extended' : 'approved';
      await c.query(
        'UPDATE loan_changes SET status=$2,decided_by=$3,decided_at=now() WHERE id=$1',
        [d.id, status, actor],
      );
      return { status };
    });
  }
}
