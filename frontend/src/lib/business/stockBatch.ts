// Copia de mobile/src/business/stockBatch.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { numberField } from "./model";
export function batchInput(
  recipe: string,
  version: number,
  batches: string,
  produced: string,
  expiry: string,
  today: string,
) {
  if (
    expiry &&
    (!/^20\d\d-\d\d-\d\d$/.test(expiry) ||
      !Number.isFinite(Date.parse(expiry)) ||
      new Date(expiry).toISOString().slice(0, 10) !== expiry ||
      expiry < today)
  )
    throw new Error("Elige una fecha de caducidad válida desde hoy.");
  return {
    recipe,
    version,
    batches: numberField(batches, "Tandas", false, 1, 10000),
    produced: numberField(produced, "Porciones", false, 1, 1e12),
    expiry: expiry || undefined,
  };
}
export function suggestedYield(count: string, portions: number) {
  return /^\d+$/.test(count) && Number(count) > 0 && Number(count) <= 10000
    ? String(Number(count) * portions)
    : "";
}
