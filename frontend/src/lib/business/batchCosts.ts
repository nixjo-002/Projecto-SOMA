// Copia de mobile/src/business/batchCosts.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { numberField } from "./model";

export const emptyEstimate = {
  water: "",
  waterBatches: "",
  monthlyLight: "",
  monthlyBatches: "",
  rate: "",
  goal: "",
  days: "",
  hours: "",
  bill: "",
  kwh: "",
  watts: "",
  minutes: "",
  refill: "",
  batches: "",
  other: "",
};
export type Estimate = typeof emptyEstimate;

export function estimateCosts(v: Estimate, active: number) {
  const usd = (s: string, label: string) => numberField(s, label, true);
  const count = (s: string, label: string, max = 100000) => numberField(s, label, false, 1, max);
  const hourly = !active
    ? 0
    : v.rate
      ? usd(v.rate, "Valor de la hora")
      : Math.round(
          usd(v.goal, "Tu sueldo mensual") /
            (count(v.days, "Días de trabajo", 31) * count(v.hours, "Horas al día", 24)),
        );
  if (active && !hourly) throw Error("Revisa tu sueldo y tus horas de trabajo.");
  const electricity =
    v.monthlyLight || v.monthlyBatches
      ? usd(v.monthlyLight, "Luz del negocio") / count(v.monthlyBatches, "Tandas al mes")
      : v.bill || v.kwh || v.watts || v.minutes
        ? (usd(v.bill, "Valor de la luz") / count(v.kwh, "Consumo de la factura")) *
          (count(v.watts, "Potencia") / 1000) *
          (count(v.minutes, "Minutos encendido", 10080) / 60)
        : 0;
  const water =
    v.water || v.waterBatches
      ? usd(v.water, "Agua del negocio") / count(v.waterBatches, "Tandas por factura de agua")
      : 0;
  const gas =
    v.refill || v.batches
      ? usd(v.refill, "Precio de la recarga") / count(v.batches, "Tandas por recarga")
      : 0;
  const other = v.other ? numberField(v.other, "Otros gastos", true, 0) : 0;
  const extras = Math.round(electricity + water + gas + other);
  if (extras > 10000000) throw Error("Revisa los gastos de la tanda.");
  return { hourly, labor: Math.round((hourly * active) / 60), electricity, water, gas, other, extras };
}

export type CostDefaults = { revision: number; values: Partial<Estimate> };
export function defaultEstimate(defaults?: CostDefaults) {
  return { ...emptyEstimate, ...defaults?.values };
}
export function profileTotals(value: Estimate) {
  const includesWork = !!(value.rate || value.goal || value.hours || value.days);
  return estimateCosts(value, includesWork ? 60 : 0);
}

// Empty services are omitted, never inferred from another expense.
export function excludedServices(v: Estimate) {
  return [!v.monthlyLight && !v.bill && "luz", !v.water && "agua", !v.refill && "gas"]
    .filter(Boolean)
    .join(", ");
}

export function monthlyBatchOptions(days: string) {
  if (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 31) return [];
  return [1, 2, 3].map((n) => ({ key: String(Number(days) * n), label: n + " al día" }));
}

export function serviceBreakdown(value: Estimate) {
  const amounts = estimateCosts(value, 0);
  return [
    { label: "Luz", cents: amounts.electricity, batches: value.monthlyBatches },
    { label: "Agua", cents: amounts.water, batches: value.waterBatches },
    { label: "Gas", cents: amounts.gas, batches: value.batches },
    { label: "Otros gastos", cents: amounts.other, batches: "" },
  ].filter((row) => row.cents > 0);
}

// El montaje puede requerir trabajo y materiales extra sin otro ciclo de horno.
export function withoutUtilities(value: Estimate): Estimate {
  const { rate, goal, days, hours, other } = value;
  return { ...emptyEstimate, rate, goal, days, hours, other };
}
