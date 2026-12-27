import { serviceIncome, type GroupIncome } from './serviceIncome';
import { formatMemberName, type MemberNameParts } from './memberName';

export type Code = 'group' | 'business' | 'personal' | 'web';
export type Plan = {
  reminder: number;
  grace: number;
  code: Code;
  title: string;
  service: string;
  months: number;
  cents: number;
  revision: number;
};
export type Entry = {
  id: string;
  plan: Code;
  service: string;
  target: string;
  actor: string;
  discount: number;
  reason: string | null;
  action: 'courtesy' | 'payment' | 'pause' | 'resume';
  cents: number;
  units: number;
  starts: string;
  ends: string;
  accessUntil: string;
  reference: string;
  created: string;
  recordedOn: string;
};
type Transfer = GroupIncome &
  MemberNameParts & {
    id: string;
    reconciliation: 'matched' | 'missing' | 'voided' | 'recipient' | 'kind' | 'amount' | 'date';
    paid: number;
    coveredSavings: number;
    coveredFund: number;
  };
export type Data = {
  settings: { instructions: string; revision: number };
  changes: { day: string; revision: number; actor: string; before: Plan; after: Plan; plan: Code }[];
  pending: {
    id: string;
    target: string;
    plan: Code;
    reference: string;
    cents: number;
    months: number;
    submitted: string;
  }[];
  today: string;
  plans: Plan[];
  events: Entry[];
  payouts: Transfer[];
  groups: {
    id: string;
    name: string;
    cycle_year: number;
    slug: string | null;
    amount: string | null;
    enabled: boolean | null;
  }[];
  users: (MemberNameParts & {
    id: string;
    cedula: string;
    personal: boolean | null;
    active: boolean;
    telefono: string | null;
    memberships: { id: string; status: string | null; admin: boolean | null }[];
  })[];
};

function transfer(p: Transfer) {
  return {
    id: p.id,
    groupId: p.groupId,
    day: p.day,
    period: p.period,
    cents: p.cents,
    name: formatMemberName(p),
    reconciliation: p.reconciliation,
    paid: p.paid,
    coveredSavings: p.coveredSavings,
    coveredFund: p.coveredFund,
    outstanding: p.savings + p.fund,
  };
}

// Group by the local date of receipt, independent of the group's billing period.
function collections(today: string, events: Entry[], payouts: Transfer[]) {
  const buckets = new Map<string, { payments: Entry[]; groups: Transfer[] }>();
  function bucket(day: string) {
    const month = day.slice(0, 7);
    if (!buckets.has(month)) buckets.set(month, { payments: [], groups: [] });
    return buckets.get(month)!;
  }
  bucket(today);
  for (const event of events) {
    if (event.service !== 'group' && event.action === 'payment')
      bucket(event.recordedOn).payments.push(event);
  }
  for (const p of payouts) bucket(p.day).groups.push(p);
  return [...buckets]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, { payments, groups }]) => {
      const income = serviceIncome(today, month, payments, groups);
      const matched = groups.reduce((sum, p) => sum + (p.reconciliation === 'matched' ? p.cents : 0), 0);
      return {
        month,
        total: income.total,
        individual: income.individual,
        groups: income.groups,
        amounts: Object.fromEntries(income.amounts),
        matched,
        flagged: income.groups - matched,
        transfers: groups.map(transfer),
        payments: payments.map((e) => e.id),
      };
    });
}

export function mobileServices({
  today,
  plans,
  users,
  groups,
  events,
  pending,
  payouts,
  changes,
  settings,
}: Data) {
  const r = serviceIncome(today, today.slice(0, 7), events, payouts);
  const through = new Date(Date.parse(today + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10);
  const pendingPrices = new Map(pending.map((p) => [p.target + '/' + p.plan, p.cents]));
  const forecast = r.activeAccounts
    .filter((e) => e.ends <= through && e.cents > 0)
    .reduce(
      (sum, e) =>
        sum +
        (pendingPrices.get(e.target + '/' + e.plan) ?? plans.find((p) => p.code === e.plan)?.cents ?? 0),
      0,
    );
  const due = (entries: Entry[], status: string) =>
    entries.map(({ target, plan, ends, accessUntil }) => ({
      target,
      plan,
      ends,
      accessUntil,
      status,
    }));
  return {
    settings,
    changes,
    today,
    plans,
    groups,
    events,
    pending,
    users: users.map((u) => ({
      id: u.id,
      name: formatMemberName(u),
      cedula: u.cedula,
      phone: u.telefono,
      active: u.active,
      memberships: u.memberships,
      personal: u.personal,
    })),
    summary: {
      forecast,
      total: r.total,
      groups: r.groups,
      individual: r.individual,
      active: r.active,
      paused: r.paused,
      grace: r.grace.length,
      expired: r.expired.length,
      amounts: Object.fromEntries(r.amounts),
      due: [...due(r.grace, 'En gracia'), ...due(r.soon, 'Vence pronto'), ...due(r.expired, 'Vencido')],
    },
    payouts: r.paid.map(transfer),
    collections: collections(today, events, payouts),
  };
}
