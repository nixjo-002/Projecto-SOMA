import type { Summary } from "./GroupResults";

const cents = (value: number) => Math.round(value * 100);

export function reconcileCash(a: NonNullable<Summary["audit"]>, vouchers: number) {
  const c = a.cash;
  const adjustments = {
    "Gestión cobrada": -a.management,
    "Gestión entregada": a.payouts,
    "Sin asignar (neto)": -a.unallocated,
    "Gestión adelantada": -c.adminFeeAdvances,
    "Otros ajustes de asignación":
      (cents(c.totalCollected) - cents(vouchers) + cents(a.unallocated) + cents(a.management)) / 100,
  };
  const residual =
    cents(c.cash) - cents(a.physical) - Object.values(adjustments).reduce((sum, n) => sum + cents(n), 0);
  return { adjustments, residual: residual / 100, difference: (cents(c.cash) - cents(a.physical)) / 100 };
}

export function fundingSummary(ventures: NonNullable<Summary["ventures"]>) {
  const sources: Record<string, number> = {};
  let gaps = 0;
  let total = 0;
  for (const v of ventures) {
    let funded = 0;
    for (const [key, amount] of Object.entries(v.byBucket)) {
      sources[key] = (sources[key] ?? 0) + cents(amount);
      funded += cents(amount);
    }
    if (funded !== cents(v.principal)) gaps++;
    total += funded;
  }
  return {
    gaps,
    total: total / 100,
    sources: Object.fromEntries(
      Object.entries(sources)
        .filter(([, n]) => n)
        .map(([key, n]) => [key, n / 100]),
    ),
  };
}
