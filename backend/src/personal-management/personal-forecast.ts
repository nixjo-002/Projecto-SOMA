import { fromCents, toCents } from '../common/money';
import { paymentOccurrences } from './personal-planning';

type Flow = { id?: string; kind: 'income' | 'expense'; description: string; amount: string };
export type Recurring = Flow & {
  partial_paid?: string;
  due_on: string | Date;
  frequency: string;
  day_of_month?: number;
};
export type Collection = {
  id: string;
  name: string;
  month: string;
  concept: string;
  amount: string;
};
type Goal = {
  id?: string;
  name: string;
  plan: { remaining: number; perMonth: number | null; late: boolean };
};
const dateKey = (date: string | Date) =>
  (typeof date === 'string' ? date : date.toISOString()).slice(0, 10);

// Los planes se confirman en banco. La caja administrada y las reservas nunca
// se convierten en ingresos personales. Los atrasos propios se arrastran una vez.
export function forecast(
  today: string,
  balances: { bank: number; cash: number; managed: number; saved: number },
  plans: (Flow & { planned_on: string | Date; status: string })[],
  recurring: Recurring[],
  goals: Goal[],
  collections: Collection[],
) {
  const [year, month] = today.split('-').map(Number);
  const until = new Date(Date.UTC(year, month + 11, 0))
    .toISOString()
    .slice(0, 10);
  const entries = [
    ...plans
      .filter((p) => p.status === 'planned')
      .map((p) => ({ ...p, date: dateKey(p.planned_on), futureSeries: false })),
    ...recurring.flatMap((p) =>
      paymentOccurrences(
        {
          dueOn: dateKey(p.due_on),
          frequency: p.frequency,
          dayOfMonth: p.day_of_month,
        },
        today,
        until,
      ).map((date, index) => ({ ...p, date, futureSeries: index > 0,
        amount: index ? String(fromCents(toCents(p.amount) + toCents(p.partial_paid ?? 0))) : p.amount,
      })),
    ),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.kind === b.kind ? 0 : a.kind === 'income' ? -1 : 1),
  );
  let own = toCents(balances.bank);
  let managed = toCents(balances.managed);
  let reserved = toCents(balances.saved);
  const remaining = goals.map((g) => toCents(g.plan.remaining));
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = new Date(Date.UTC(year, month - 1 + i, 1))
      .toISOString()
      .slice(0, 7);
    // Al cierre, los pagos de ese mes ya salieron del banco. Solo se
    // mantienen apartados los pagos futuros y una cuota por serie activa.
    const futureDebt = plans.reduce((sum, p) =>
      p.status === 'planned' && p.kind === 'expense' && dateKey(p.planned_on).slice(0, 7) > key
        ? sum + toCents(p.amount) : sum, 0)
      + recurring.reduce((sum, p) => p.kind === 'expense' &&
        (p.frequency !== 'one_time' || dateKey(p.due_on).slice(0, 7) > key)
        ? sum + toCents(p.amount) + (dateKey(p.due_on).slice(0, 7) <= key ? toCents(p.partial_paid ?? 0) : 0) : sum, 0);
    const opening = own;
    let income = 0,
      expense = 0;
    const movements = entries
      .filter((e) => (e.date < today ? today : e.date).startsWith(key))
      .map((e) => {
        const cents = toCents(e.amount);
        if (e.kind === 'income') income += cents;
        else expense += cents;
        own += e.kind === 'income' ? cents : -cents;
        return {
          date: e.date,
          ...(e.futureSeries ? { futureSeries: true, obligationId: e.id } : {}),
          description: e.description,
          amount: fromCents(e.kind === 'income' ? cents : -cents),
          balance: fromCents(own),
        };
      });
    const groups = new Map<
      string,
      {
        name: string;
        cents: number;
        details: { concept: string; amount: number }[];
      }
    >();
    for (const c of collections.filter((c) => c.month === key)) {
      const group = groups.get(c.id) ?? { name: c.name, cents: 0, details: [] };
      const amount = toCents(c.amount);
      group.cents += amount;
      managed += amount;
      group.details.push({ concept: c.concept, amount: fromCents(amount) });
      groups.set(c.id, group);
    }
    const savings = goals.flatMap(({ id, name, plan }, j) => {
      if (plan.late || !plan.perMonth || !remaining[j]) return [];
      const amount = Math.min(remaining[j], toCents(plan.perMonth));
      remaining[j] -= amount;
      reserved += amount;
      return [{ goalId: id, name, amount: fromCents(amount) }];
    });
    return {
      month: key,
      opening: fromCents(opening),
      income: fromCents(income),
      expense: fromCents(expense),
      movements,
      groups: Array.from(groups, ([id, g]) => ({
        id,
        name: g.name,
        amount: fromCents(g.cents),
        details: g.details,
      })),
      savings,
      reserved: fromCents(reserved),
      ownBank: fromCents(own),
      bank: fromCents(own + managed),
      reservedDebt: fromCents(futureDebt),
      free: fromCents(own + toCents(balances.cash) - reserved - futureDebt),
    };
  });
  return {
    bank: fromCents(toCents(balances.bank) + toCents(balances.managed)),
    months,
  };
}
