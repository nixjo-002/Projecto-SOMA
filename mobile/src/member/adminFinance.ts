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

// Compara importes registrados. El efectivo real lo verifica el administrador.
export function cashChecks(a: NonNullable<Summary["audit"]>, vouchers: number) {
  const result = reconcileCash(a, vouchers);
  const alerts: string[] = [];
  if (cents(a.unallocated) > 0) alerts.push("Hay cobros sin asignar. Revisa los comprobantes en Caja.");
  if (cents(a.unallocated) < 0) alerts.push("Lo asignado supera los comprobantes. Revisa el historial de pagos.");
  if (result.residual !== 0) alerts.push("El cálculo del capital tiene una diferencia pendiente de revisión.");
  if (cents(a.cash.cash) < 0) alerts.push("Capital negativo. Revisa las asignaciones y los adelantos de gestión.");
  if (cents(a.capitalDifference) !== 0) alerts.push("Revisa si las cuotas emitidas cubren el capital prestado.");
  return { ...result, alerts };
}
