import { fromCents, toCents } from '../common/money';
import {
  computeCapitalBooks,
  ventureReturns,
  type VentureInput,
} from './capital-books';
import type { CapitalBucket } from './capital-funding';
import { rowsOf, type Queryable } from './group-cash';

export type ReceiptDay = {
  day: string;
  capital: string;
  interest: string;
  collected: string;
};
type Movement = {
  day: string;
  bucket: CapitalBucket;
  kind:
    | 'deposit'
    | 'transferIn'
    | 'transferOut'
    | 'withdrawal'
    | 'funding'
    | 'return';
  amount: number;
  period?: string;
  earned?: number;
  operation?: string;
};

// El libro distribuye el acumulado por mayor resto. Repartir cada cobro por
// separado puede cambiar quién recibe el último centavo.
export function personalReturns(
  venture: VentureInput,
  userId: string,
  days: ReceiptDay[],
  operation: string,
): Movement[] | null {
  const events: Movement[] = [];
  const previous = new Map<string, { capital: number; earned: number }>();
  let capitalCents = 0,
    interestCents = 0,
    totalCents = 0;
  if (
    venture.fundings.reduce((s, f) => s + f.cents, 0) !== venture.principalCents
  )
    return null;
  for (const row of days) {
    if (!row.day) return null;
    capitalCents += toCents(row.capital);
    interestCents += toCents(row.interest);
    totalCents += toCents(row.collected);
    const r = ventureReturns(venture.kind, venture.principalCents, {
      capitalCents,
      interestCents,
      totalCents,
    });
    const [snapshot] = computeCapitalBooks(
      [],
      [
        {
          ...venture,
          capitalReturnedCents: r.capitalCents,
          interestReturnedCents: r.interestCents,
        },
      ],
    ).ventures;
    for (const share of snapshot.shares) {
      if (share.userId !== userId || share.bucket === 'soma') continue;
      const last = previous.get(share.bucket);
      const amount = share.capitalReturned - (last?.capital ?? 0);
      const earned = share.earned - (last?.earned ?? 0);
      if (amount < 0 || earned < 0) return null;
      if (amount || earned)
        events.push({
          day: row.day,
          bucket: share.bucket,
          kind: 'return',
          amount: fromCents(amount),
          earned: fromCents(earned),
          operation,
        });
      previous.set(share.bucket, {
        capital: share.capitalReturned,
        earned: share.earned,
      });
    }
  }
  const totals = ventureReturns(venture.kind, venture.principalCents, {
    capitalCents,
    interestCents,
    totalCents,
  });
  return totals.capitalCents === venture.capitalReturnedCents &&
    totals.interestCents === venture.interestReturnedCents
    ? events
    : null;
}

export async function readMemberHistory(
  q: Queryable,
  groupId: string,
  userId: string,
  ventures: VentureInput[],
) {
  const params = [groupId, userId];
  const personal = await q.query(
    `
 WITH entries(at_time,kind,bucket,period,amount) AS (
 SELECT v.date AT TIME ZONE 'UTC','deposit',c.type,c.period,a.amount-coalesce(a.fine_amount,0)
 FROM voucher_allocations a JOIN vouchers v ON v.id=a.voucher_id JOIN charges c ON c.id=a.charge_id
 WHERE c.group_id=$1 AND c.user_id=$2 AND c.type IN ('fee','agasajo','extra_savings')
 UNION ALL
 SELECT t.date AT TIME ZONE 'UTC','transferIn',c.type,c.period,t.amount-t.fine_amount
 FROM internal_transfers t JOIN charges c ON c.id=t.to_charge_id WHERE t.group_id=$1 AND c.group_id=$1
 AND c.user_id=$2 AND c.type IN ('fee','agasajo','extra_savings')
 UNION ALL
 SELECT t.date AT TIME ZONE 'UTC','transferOut',c.type,c.period,t.amount
 FROM internal_transfers t JOIN charges c ON c.id=t.from_charge_id WHERE t.group_id=$1 AND c.group_id=$1
 AND c.user_id=$2 AND c.type IN ('fee','agasajo','extra_savings')
 UNION ALL
 SELECT delivered_at,'withdrawal','extra_savings',NULL,amount FROM extra_savings_withdrawal_deliveries
 WHERE group_id=$1 AND user_id=$2)
 SELECT to_char(at_time AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS day,kind,
 CASE WHEN bucket='extra_savings' THEN 'extra' ELSE bucket END bucket,period,sum(amount)::float8 amount
 FROM entries WHERE amount>0 GROUP BY 1,2,3,4`,
    params,
  );
  const entries = rowsOf<Movement>(personal);
  const events = entries.filter((entry) => !!entry.day);
  let incomplete = entries.length - events.length;
  const mine = ventures.filter((v) =>
    v.fundings.some((f) => f.userId === userId),
  );
  if (mine.length) {
    const funding = await q.query(
      `
 SELECT coalesce(f.loan_id,f.activity_id) id,f.bucket,a.name,
 to_char(f.created_at AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS day
 FROM capital_fundings f LEFT JOIN extra_activities a ON a.id=f.activity_id AND a.group_id=f.group_id
 WHERE f.group_id=$1 AND f.user_id=$2 ORDER BY f.created_at,f.id`,
      params,
    );
    const labels = rowsOf<{
      id: string;
      bucket: CapitalBucket;
      day: string;
      name: string | null;
    }>(funding);
    const receipts = await q.query(
      `
 WITH charges_mine AS (
 SELECT c.id,c.type,coalesce(c.loan_id,c.activity_id) operation FROM charges c
 WHERE c.group_id=$1 AND c.type IN ('loan_capital','loan_interest','extra_activity')
 AND (c.loan_id=ANY($2::uuid[]) OR c.activity_id=ANY($2::uuid[]))
 ), payments(operation,at_time,kind,amount) AS (
 SELECT c.operation,v.date AT TIME ZONE 'UTC',c.type,a.amount-coalesce(a.fine_amount,0)
 FROM charges_mine c JOIN voucher_allocations a ON a.charge_id=c.id JOIN vouchers v ON v.id=a.voucher_id
 UNION ALL SELECT c.operation,t.date AT TIME ZONE 'UTC',c.type,t.amount-t.fine_amount
 FROM charges_mine c JOIN internal_transfers t ON t.to_charge_id=c.id WHERE t.group_id=$1
 UNION ALL SELECT activity_id,sold_at,'extra_activity',amount FROM extra_activity_sales
 WHERE group_id=$1 AND activity_id=ANY($2::uuid[]) AND reversed_at IS NULL)
 SELECT operation,to_char(at_time AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS day,
 coalesce(sum(amount) FILTER(WHERE kind='loan_capital'),0)::text capital,
 coalesce(sum(amount) FILTER(WHERE kind='loan_interest'),0)::text interest,
 coalesce(sum(amount) FILTER(WHERE kind='extra_activity'),0)::text collected
 FROM payments GROUP BY 1,2 ORDER BY 2`,
      [groupId, mine.map((v) => v.id)],
    );
    const grouped = new Map<string, ReceiptDay[]>();
    for (const row of rowsOf<ReceiptDay & { operation: string }>(receipts)) {
      const list = grouped.get(row.operation) ?? [];
      list.push(row);
      grouped.set(row.operation, list);
    }
    const numbers = new Map(
      [...new Set(labels.map((f) => f.id))].map((id, i) => [id, i + 1]),
    );
    for (const venture of mine) {
      const parts = labels.filter((f) => f.id === venture.id);
      const title =
        venture.kind === 'loan' ? 'Préstamo' : (parts[0]?.name ?? 'Actividad');
      const operation = title + ' · ' + numbers.get(venture.id);
      const funds = venture.fundings.filter((f) => f.userId === userId);
      if (
        !funds.every((f) => parts.some((p) => p.bucket === f.bucket && p.day))
      ) {
        incomplete++;
        continue;
      }
      for (const part of parts) {
        const fund = funds.find((f) => f.bucket === part.bucket);
        if (fund)
          events.push({
            day: part.day,
            bucket: part.bucket,
            kind: 'funding',
            amount: fromCents(fund.cents),
            operation,
          });
      }
      const returned = personalReturns(
        venture,
        userId,
        grouped.get(venture.id) ?? [],
        operation,
      );
      if (
        returned &&
        returned.every((e) =>
          parts.some((p) => p.bucket === e.bucket && p.day <= e.day),
        )
      )
        events.push(...returned);
      else incomplete++;
    }
  }
  return {
    events: events.sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        a.kind.localeCompare(b.kind) ||
        a.bucket.localeCompare(b.bucket),
    ),
    incomplete,
  };
}
