export type ServicePayment = {
  id: string;
  target: string;
  service: string;
  plan: string;
  ends: string;
  autoRenew?: boolean;
  accessUntil?: string;
  action: 'courtesy' | 'payment' | 'pause' | 'resume';
  recordedOn: string;
  cents: number;
  units: number;
};
export type GroupIncome = {
  groupId: string;
  day: string;
  period: string;
  cents: number;
  savings: number;
  fund: number;
};

export function serviceIncome<E extends ServicePayment, P extends GroupIncome>(
  today: string,
  month: string,
  events: E[],
  payouts: P[],
) {
  const latest = new Map<string, E>();
  const amounts = new Map<string, number>();
  const months = new Set([today.slice(0, 7)]);
  let individual = 0,
    groups = 0,
    savings = 0,
    fund = 0;
  for (const e of events) {
    if (e.service === 'group') continue;
    const key = e.target + '/' + e.service;
    const previous = latest.get(key);
    if (!previous || BigInt(previous.id) < BigInt(e.id)) latest.set(key, e);
    if (e.action !== 'payment') continue;
    months.add(e.recordedOn.slice(0, 7));
    if (e.recordedOn.slice(0, 7) !== month) continue;
    const amount = e.cents * e.units;
    amounts.set(e.plan, (amounts.get(e.plan) ?? 0) + amount);
    individual += amount;
  }
  const paid = payouts.filter((p) => {
    months.add(p.day.slice(0, 7));
    savings += p.savings;
    fund += p.fund;
    if (p.day.slice(0, 7) !== month) return false;
    groups += p.cents;
    return true;
  });
  const through = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
  const accounts = [...latest.values()].sort((a, b) => a.ends.localeCompare(b.ends));
  const active = accounts.filter((e) => e.ends > today && e.action !== 'pause');
  const grace = accounts.filter(
    (e) => e.action !== 'pause' && e.ends <= today && (e.accessUntil ?? e.ends) > today,
  );
  return {
    grace,
    months: [...months].sort().reverse(),
    paid,
    amounts,
    individual,
    groups,
    total: groups + individual,
    savings,
    fund,
    active: active.length,
    activeAccounts: active,
    paused: accounts.filter((e) => (e.accessUntil ?? e.ends) > today && e.action === 'pause').length,
    expired: accounts.filter((e) => (e.accessUntil ?? e.ends) <= today).reverse(),
    soon: active.filter((e) => !e.autoRenew && e.ends <= through),
  };
}
