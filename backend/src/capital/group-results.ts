import { fromCents, toCents } from '../common/money';
import { ventureReturns } from './capital-books';
import { Queryable, rowsOf } from './group-cash';

type Event = { period: string; kind: string; amount: string };
type Activity = {
  cost: string;
  collected: string;
  status: string;
  funded: string;
};
type Loans = {
  count: number;
  returned: string;
  billed: string;
  pending: string;
  interest: string;
  expected: string;
  missing: number;
};

// Cada importe se suma una sola vez. Un traspaso puede liquidar una cuota sin aportar efectivo.
export function results(
  year: number,
  events: Event[],
  loans: Loans,
  activities: Activity[],
) {
  const months = new Map<string, number>();
  for (let i = 1; i <= 12; i++)
    months.set(`${year}-${String(i).padStart(2, '0')}`, 0);
  const totals = new Map<string, number>();
  for (const { period, kind, amount } of events) {
    const cents = toCents(amount);
    totals.set(kind, (totals.get(kind) ?? 0) + cents);
    if (kind !== 'lent') months.set(period, (months.get(period) ?? 0) + cents);
  }
  const get = (key: string) => totals.get(key) ?? 0;
  const inflows = [...months.values()].reduce((a, b) => a + b, 0);
  let invested = 0,
    recovered = 0,
    gain = 0,
    loss = 0,
    exposed = 0;
  let missing = loans.missing;
  for (const row of activities) {
    const cost = toCents(row.cost);
    const r = ventureReturns('activity', cost, {
      totalCents: toCents(row.collected),
    });
    invested += cost;
    recovered += r.capitalCents;
    gain += r.interestCents;
    if (row.status === 'archived') loss += cost - r.capitalCents;
    else exposed += cost - r.capitalCents;
    if (cost !== toCents(row.funded)) missing++;
  }
  return {
    year,
    inflows: fromCents(inflows),
    // Solo capital exigible y costo pendiente de actividades abiertas. No es saldo de caja.
    inUse: fromCents(toCents(loans.pending) + exposed),
    sources: {
      vouchers: fromCents(get('voucher')),
      sales: fromCents(get('sale')),
      movements: fromCents(get('movement')),
      repayments: fromCents(get('recovery')),
    },
    months: [...months]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, cents]) => ({ period, amount: fromCents(cents) })),
    loans: {
      count: loans.count,
      lent: fromCents(get('lent')),
      returned: Number(loans.returned),
      pending: Number(loans.pending),
      interest: Number(loans.interest),
      expected: Number(loans.expected),
    },
    activities: {
      count: activities.length,
      invested: fromCents(invested),
      recovered: fromCents(recovered),
      gain: fromCents(gain),
      loss: fromCents(loss),
      exposed: fromCents(exposed),
    },
    missing,
    capitalDifference: fromCents(get('lent') - toCents(loans.billed)),
  };
}

export async function readResults(
  db: Queryable,
  groupId: string,
  year: number,
) {
  // Los timestamp sin zona se guardan en UTC. El mes del cobro puede diferir del período de la cuota.
  const events = await db.query(
    `
    WITH event(at_time, kind, amount) AS (
      SELECT date AT TIME ZONE 'UTC','voucher',amount FROM vouchers WHERE group_id=$1
      UNION ALL SELECT v.date AT TIME ZONE 'UTC','voucher',a.amount FROM vouchers v
        JOIN voucher_allocations a ON a.voucher_id=v.id JOIN charges c ON c.id=a.charge_id
        WHERE v.group_id IS NULL AND c.group_id=$1
      UNION ALL SELECT sold_at,'sale',amount FROM extra_activity_sales WHERE group_id=$1 AND reversed_at IS NULL
      UNION ALL SELECT date AT TIME ZONE 'UTC','movement',amount FROM liquidity_movements WHERE group_id=$1 AND type='in'
      UNION ALL SELECT p.paid_at AT TIME ZONE 'UTC','recovery',p.amount FROM liquidity_movement_payments p
        JOIN liquidity_movements m ON m.id=p.movement_id WHERE m.group_id=$1 AND m.type='out' AND p.savings_user_id IS NULL
      UNION ALL SELECT created_at AT TIME ZONE 'UTC','lent',amount FROM loans WHERE group_id=$1
    )
    SELECT COALESCE(to_char(at_time AT TIME ZONE 'America/Guayaquil','YYYY-MM'),'') period, kind, sum(amount)::text amount
    FROM event GROUP BY 1,2`,
    [groupId],
  );
  const loans = await db.query(
    `
    WITH payments AS (
      SELECT type, amount, status, interest_waived, coalesce(paid_amount,0)-coalesce(fine_amount,0) base
      FROM charges WHERE group_id=$1 AND type IN ('loan_capital','loan_interest')
    )
    SELECT (SELECT count(*)::int FROM loans WHERE group_id=$1) AS count,
      (SELECT count(*)::int FROM loans l WHERE l.group_id=$1 AND l.amount <>
        (SELECT coalesce(sum(f.amount),0) FROM capital_fundings f WHERE f.loan_id=l.id)) missing,
      coalesce(sum(amount) FILTER (WHERE type='loan_capital'),0)::text billed,
      coalesce(sum(base) FILTER (WHERE type='loan_capital'),0)::text returned,
      coalesce(sum(greatest(0,amount-base)) FILTER (WHERE type='loan_capital' AND status IN ('pending','partial')),0)::text pending,
      coalesce(sum(base) FILTER (WHERE type='loan_interest'),0)::text interest,
      coalesce(sum(greatest(0,amount-base)) FILTER (WHERE type='loan_interest' AND status IN ('pending','partial')
        AND NOT coalesce(interest_waived,false)),0)::text expected FROM payments`,
    [groupId],
  );
  const activities = await readActivityRows(db, groupId);
  return results(
    year,
    rowsOf<Event>(events),
    rowsOf<Loans>(loans)[0],
    activities,
  );
}

async function readActivityRows(db: Queryable, groupId: string) {
  const data = await db.query(
    `SELECT a.id, a.name, a.status, a.created_at, a.investment_cost::text cost,
      (SELECT coalesce(sum(amount),0)::text FROM capital_fundings WHERE activity_id=a.id AND group_id=$1) funded,
      (SELECT coalesce(sum(coalesce(paid_amount,0)-coalesce(fine_amount,0)),0)::text FROM charges
       WHERE activity_id=a.id AND group_id=$1 AND type='extra_activity') payments,
      (SELECT coalesce(sum(amount),0)::text FROM extra_activity_sales
       WHERE activity_id=a.id AND group_id=$1 AND reversed_at IS NULL) sales
     FROM extra_activities a WHERE a.group_id=$1 ORDER BY a.created_at DESC, a.id`,
    [groupId],
  );
  return rowsOf<
    Omit<Activity, 'collected'> & {
      id: string;
      name: string;
      created_at: Date;
      payments: string;
      sales: string;
    }
  >(data).map((row) => ({
    ...row,
    collected: String(fromCents(toCents(row.payments) + toCents(row.sales))),
  }));
}

export async function activityResults(db: Queryable, groupId: string) {
  const rows = await readActivityRows(db, groupId);
  return rows.map((row) => {
    const cost = toCents(row.cost);
    const { capitalCents, interestCents } = ventureReturns('activity', cost, {
      totalCents: toCents(row.collected),
    });
    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      archived: row.status === 'archived',
      cost: fromCents(cost),
      payments: fromCents(toCents(row.payments)),
      sales: fromCents(toCents(row.sales)),
      recovered: fromCents(capitalCents),
      gain: fromCents(interestCents),
      funded: fromCents(toCents(row.funded)),
    };
  });
}
