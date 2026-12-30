import { createHash } from 'node:crypto';
import type { Fee, LoanRecord } from '@/app/admin/groups/[slug]/types';
import { fineDetail, type FineDetail } from './fineDetail';
import {
  amountPaidInPeriod,
  loanChargeTypes,
  loanIdOf,
  netPaid,
  pendingOf,
  summarizeLoans,
  type LoanMember,
} from './loanPortfolio';
import { formatMemberName, type MemberNameParts } from './memberName';
import { ecuadorDay } from './memberPanel';
import { buildLoanSchedule, maxLoanTermForCycle } from './loanSchedule';
import { fromCents, toCents, splitCents } from '@/utils/money';
import type { GroupResults } from './groupResults';
import type { AdminLoanRequest } from './loanRequests';
import type { LoanChange } from './loanChanges';
import type { FundingPreview } from './capitalBooks';

type Group = {
  id: string;
  cycle_year: number;
  capital_books?: boolean;
  modules_config?: Record<string, unknown>;
  members?: (MemberNameParts & { id: string; status: string })[];
};
type Fetcher = (path: string, options?: RequestInit) => Promise<unknown>;
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
function terms(year: number, date: string) {
  const [y, m] = date.split('-').map(Number);
  const from = new Date(y, m - 1, 15);
  const max = y === year || (y === year - 1 && m === 12) ? Math.min(12, maxLoanTermForCycle(year, from)) : 0;
  return { max, from };
}
export async function mobilePortfolio(
  group: Group,
  action: string,
  body: Record<string, unknown>,
  fetch: Fetcher,
) {
  const id = encodeURIComponent(group.id);
  const ok = (data: unknown) => ({ status: 200, data });
  const error = (message: string, status = 400) => ({ status, data: { message } });
  const stale = () => error('Los datos cambiaron. Actualiza la cartera y vuelve a revisar.', 409);
  const config = group.modules_config?.loans as
    { enabled?: boolean; interestRate?: number; maxAmount?: number; paymentDayOfMonth?: number } | undefined;
  if (!config?.enabled) return error('Préstamos está desactivado en este grupo.', 403);
  const year = group.cycle_year;
  if (action === 'goals') return ok(await fetch('/loan-suggestions/group/' + id));
  if (action === 'requests') {
    const [requests, changes] = await Promise.all([
      fetch('/loan-requests/group/' + id) as Promise<AdminLoanRequest[]>,
      fetch('/loan-changes/manage/' + id) as Promise<LoanChange[]>,
    ]);
    return ok({
      groupId: group.id,
      requests: requests.map((r) => ({
        id: r.id,
        name: formatMemberName(r),
        amount: r.amount,
        months: r.term_months,
        status: r.status,
        reason: r.reason,
        note: r.resolution_note,
        approved: r.approved_amount,
        term: r.approved_term_months,
        day: ecuadorDay(r.created_at),
      })),
      changes,
    });
  }
  const [loans, raw, clock] = await Promise.all([
    fetch('/loans/group/' + id) as Promise<LoanRecord[]>,
    fetch('/charges/group/' + id) as Promise<Fee[]>,
    fetch('/time') as Promise<{ systemTime: string }>,
  ]);
  const now = new Date(clock.systemTime),
    today = ecuadorDay(now),
    { max, from } = terms(year, today);
  const period = today.slice(0, 7).startsWith(year + '-')
    ? today.slice(0, 7)
    : year + (Number(today.slice(0, 4)) < year ? '-01' : '-12');
  const fees = raw.filter((f) => loanChargeTypes.has(f.type) || (f.type === 'fine' && loanIdOf(f)));
  const roster = group.members ?? [];
  const members = roster
    .map((m) => ({ id: m.id, name: formatMemberName(m), active: m.status === 'active' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const rate = Number(config.interestRate || 0),
    limit = Number(config.maxAmount || 0),
    day = Number(config.paymentDayOfMonth || 15);
  const cash = async () => {
    const data = (await fetch('/loans/group/' + id + '/liquidity')) as { availableLiquidity: number };
    return data.availableLiquidity;
  };
  if (action === 'preview' || action === 'create') {
    const { amount, months } = body;
    const member = members.find((m) => m.active && m.id === body.member);
    if (
      !member ||
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      Number(amount.toFixed(2)) !== amount ||
      typeof months !== 'number' ||
      !Number.isInteger(months) ||
      months < 1 ||
      months > max ||
      (limit > 0 && amount > limit)
    )
      return error('Revisa el socio, el monto y el plazo del ciclo.');
    const available = await cash();
    if (!Number.isFinite(available) || amount > available)
      return error('No hay suficiente dinero disponible para prestar.');
    const schedule = buildLoanSchedule({ amount, termMonths: months, ratePercent: rate, from });
    if (
      schedule.rows.some(
        (r) =>
          !r.period.startsWith(year + '-') ||
          fees.some((f) => f.user_id === member.id && loanChargeTypes.has(f.type) && f.period === r.period),
      )
    )
      return error('El socio ya tiene cuotas en ese plazo. Revisa su calendario.');
    const funding = group.capital_books
      ? ((await fetch('/capital/group/' + id + '/funding-preview?amount=' + amount.toFixed(2))) as FundingPreview)
          .rows
      : [];
    const payload = { groupId: group.id, userId: member.id, amount, termMonths: months, interestRate: rate };
    const revision = digest([payload, today, member.name, available, day, schedule, funding]);
    if (action === 'preview')
      return ok({
        ...schedule,
        revision,
        rate,
        day,
        funding: funding.map((r) => ({ name: r.name, bucket: r.bucketLabel, amount: r.amount })),
      });
    if (body.revision !== revision) return stale();
    return ok(
      await fetch('/loans', {
        method: 'POST',
        body: JSON.stringify({ ...payload, simulatedDate: clock.systemTime }),
      }),
    );
  }
  const details = new Map<string, FineDetail[]>();
  const fines = new Map<string, FineDetail>();
  for (const fee of fees) {
    const detail = fineDetail(fee, group.modules_config ?? {}, now, loans);
    if (!detail) continue;
    fines.set(fee.id, detail);
    const key = loanIdOf(fee);
    if (key) details.set(key, [...(details.get(key) ?? []), detail]);
  }
  const summary = summarizeLoans(loans, fees, roster as LoanMember[], period, today, details);
  const revisionFor = (loan: LoanRecord) =>
    digest([
      loan.id,
      loan.status,
      loan.term_months,
      loan.original_amount,
      loan.interest_rate,
      fees
        .filter((f) => loanIdOf(f) === loan.id)
        .map((f) => [
          f.id,
          f.amount,
          f.paid_amount,
          f.fine_amount,
          f.status,
          f.interest_waived,
          f.period,
          f.due_date,
        ])
        .sort(),
    ]);
  if (action !== 'list') {
    const row = summary.rows.find((r) => r.loan.id === body.id);
    if (!row || body.revision !== revisionFor(row.loan)) return stale();
    const path = '/loans/' + encodeURIComponent(row.loan.id);
    if (action === 'delete') {
      if (row.hasPayments) return error('Este préstamo ya tiene pagos. No se puede eliminar.', 409);
      return ok(await fetch(path, { method: 'DELETE' }));
    }
    const { months } = body;
    const paid = row.installmentsPaid;
    const start = terms(year, ecuadorDay(row.loan.created_at));
    if (
      row.loanFees.some((f) => f.status === 'partial') ||
      typeof months !== 'number' ||
      !Number.isInteger(months) ||
      months === Number(row.loan.term_months) ||
      months <= paid ||
      months > start.max
    )
      return error('Revisa el plazo total y las cuotas con abonos parciales.');
    const remaining = row.originalCapital - (row.originalCapital / Number(row.loan.term_months)) * paid;
    const interest = toCents(row.originalCapital * (Number(row.loan.interest_rate) / 100));
    const plan = buildLoanSchedule({
      amount: row.originalCapital,
      termMonths: months,
      ratePercent: Number(row.loan.interest_rate),
      from: start.from,
    });
    const capital = splitCents(toCents(remaining), months - paid);
    const rows = plan.rows.slice(paid).map((r, i) => ({
      period: r.period,
      capital: fromCents(capital[i]),
      interest: fromCents(interest),
      total: fromCents(capital[i] + interest),
    }));
    if (
      rows.some((r) =>
        fees.some(
          (f) =>
            f.user_id === row.loan.user_id &&
            loanChargeTypes.has(f.type) &&
            f.period === r.period &&
            (f.loan_id !== row.loan.id || f.status !== 'pending'),
        ),
      )
    )
      return error('El nuevo plazo coincide con otra cuota o un cargo ya pagado.');
    if (action === 'reschedule')
      return ok({
        rows,
        total: fromCents(toCents(remaining) + interest * rows.length),
        totalInterest: fromCents(interest * rows.length),
      });
    if (action !== 'restructure') return error('Operación no disponible.');
    return ok(
      await fetch(path + '/restructure', { method: 'PATCH', body: JSON.stringify({ newTermMonths: months }) }),
    );
  }
  const [available, results] = await Promise.all([
    cash(),
    (fetch('/capital/group/' + id + '?view=results') as Promise<GroupResults>).catch((e) => {
      if (e?.status === 401) throw e;
      return null;
    }),
  ]);
  const lines = fees.flatMap((f) => {
    const fine = fines.get(f.id);
    if (f.type === 'fine' && !fine) return [];
    return [
      {
        id: f.id,
        loan: loanIdOf(f),
        member: f.user_id,
        name: members.find((m) => m.id === f.user_id)?.name,
        period: f.period,
        due: ecuadorDay(f.due_date),
        type: f.type,
        waived: !!f.interest_waived,
        paid: f.type === 'fine' ? 0 : netPaid(f),
        pending: f.type === 'fine' ? 0 : pendingOf(f),
        fine,
      },
    ];
  });
  return ok({
    year,
    period,
    today,
    available,
    rate,
    limit,
    max,
    day,
    members,
    lines,
    books: !!group.capital_books,
    capital: summary.capitalActive,
    interest: results?.year === year ? { paid: results.loans.interest, expected: results.loans.expected } : null,
    collections: Array.from({ length: 12 }, (_, i) =>
      amountPaidInPeriod(
        fees.filter((f) => loanChargeTypes.has(f.type)),
        year + '-' + String(i + 1).padStart(2, '0'),
      ),
    ),
    loans: loans.map((l) => {
      const row = summary.rows.find((r) => r.loan.id === l.id);
      return {
        id: l.id,
        member: l.user_id,
        name: members.find((m) => m.id === l.user_id)?.name || 'Socio fuera del listado',
        status: l.status,
        start: ecuadorDay(l.created_at),
        original: Number(l.original_amount ?? l.amount),
        rate: Number(l.interest_rate),
        months: Number(l.term_months),
        max: terms(year, ecuadorDay(l.created_at)).max,
        ...(row
          ? {
              active: true,
              revision: revisionFor(l),
              capital: row.capitalPending,
              paidCount: row.installmentsPaid,
              hasPayments: row.hasPayments,
              partial: row.loanFees.some((f) => f.status === 'partial'),
              regular: row.regularization,
              overdue: fromCents(row.arrears.reduce((n, r) => n + toCents(r.total), 0)),
              next: row.nextDue ? ecuadorDay(row.nextDue.due_date) : null,
            }
          : { active: false }),
      };
    }),
  });
}
