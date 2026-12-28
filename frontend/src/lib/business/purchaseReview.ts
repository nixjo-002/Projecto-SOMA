// Copia de mobile/src/business/purchaseReview.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { numberField } from "./model";
import type { Line } from "./invoice";

// Quantities remain in base units in the API. Use familiar sizes in summaries.
export function stockAmount(value: number, unit: string) {
  const convert = (unit === "g" || unit === "ml") && Number.isInteger(value) && value >= 1000;
  const label = convert
    ? unit === "g"
      ? "kg"
      : "L"
    : unit === "u"
      ? value === 1
        ? "unidad"
        : "unidades"
      : unit;
  return String(convert ? value / 1000 : value).replace(".", ",") + " " + label;
}

export function nextPending(lines: Line[], after = -1) {
  const next = lines.findIndex((line, index) => index > after && !line.approved);
  if (next >= 0) return next;
  return lines.findIndex((line, index) => index < after && !line.approved);
}
export function entryLabel(line: Line) {
  if (!line.unit) return "";
  try {
    const count = numberField(line.packs, "Paquetes", false, 1, 100000);
    const size = numberField(line.size, "Contenido");
    return stockAmount(count * size, line.unit);
  } catch {
    return "";
  }
}
