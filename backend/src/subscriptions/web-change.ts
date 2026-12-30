export type BusinessRate = {
  code: string;
  months: number;
  cents: number;
  revision: number;
};
export type Period = {
  plan: string;
  action: string;
  starts: string;
  ends: string;
  months: number;
  webUntil?: string | null;
  trial?: number | null;
};
export type WebAction = 'upgrade' | 'cancel' | 'restore';

// Only covered calendar periods with comparable tariffs can be prorated.
// End dates are exclusive. Round once after adding any full prepaid periods.
export function webQuote(
  today: string,
  history: Period[],
  rates: BusinessRate[],
) {
  const last = history[0];
  const base = rates.find((x) => x.code === 'business');
  const web = rates.find((x) => x.code === 'web');
  if (!base || !web || !last || last.action === 'pause' || last.ends <= today)
    return null;
  const days = (a: string, b: string) =>
    (Date.parse(b) - Date.parse(a)) / 86400000;
  const quote = (kind: WebAction, plan: BusinessRate, cents = 0) => ({
    kind,
    plan: plan.code,
    revision: plan.revision,
    months: plan.months,
    renewal: plan.cents,
    cents,
    ends: last.ends,
    days: days(today, last.ends),
    today,
  });
  if (last.plan === 'web') return quote('cancel', base);
  if (last.plan !== 'business') return null;
  if (last.webUntil && last.webUntil > today)
    return last.webUntil === last.ends ? quote('restore', web) : null;
  if (base.months !== web.months || web.cents <= base.cents) return null;
  let end = last.ends,
    whole = 0;
  for (const e of history) {
    if (e.action !== 'payment' && e.action !== 'courtesy') continue;
    if (
      e.plan !== 'business' ||
      e.ends !== end ||
      e.months !== base.months ||
      e.trial ||
      e.ends <= e.starts
    )
      return null;
    if (e.starts <= today) {
      const length = days(e.starts, e.ends);
      const amount = Math.max(
        1,
        Math.round(
          ((web.cents - base.cents) * (whole * length + days(today, e.ends))) /
            length,
        ),
      );
      return amount <= 10000000 ? quote('upgrade', web, amount) : null;
    }
    whole++;
    end = e.starts;
  }
  return null;
}
