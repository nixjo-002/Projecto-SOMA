import { FieldIssue } from "./editorFields";
import { grossAmount, readLine } from "./recipeDraft";

export type Measurement = {
  quantity: string;
  large?: boolean;
  before?: string;
  manual?: boolean;
  waste: string;
};

function baseAmount(text: string, large: boolean, key: string) {
  const normalized = text.trim().replace(",", ".");
  if (!normalized) throw new FieldIssue(key, "Escribe la cantidad.");
  if (!(large ? /^(?:\d+|\d*\.\d{1,3})$/ : /^\d+$/).test(normalized))
    throw new FieldIssue(
      key,
      large ? "Usa hasta tres decimales, por ejemplo 0,125." : "Escribe una cantidad entera.",
    );
  const amount = Math.round(Number(normalized) * (large ? 1000 : 1));
  if (amount < 1 || amount > 10000000)
    throw new FieldIssue(
      key,
      large ? "Usa una cantidad entre 0,001 y 10 000." : "Usa una cantidad entre 1 y 10 000 000.",
    );
  return amount;
}

export function switchMeasure(line: Measurement, large: boolean): Measurement {
  if (!!line.large === large) return line;
  function convert(value: string, key: string) {
    if (!value.trim()) return "";
    return String(baseAmount(value, !!line.large, key) / (large ? 1000 : 1)).replace(".", ",");
  }
  return {
    ...line,
    large,
    quantity: convert(line.quantity, "quantity"),
    before: line.before === undefined ? undefined : convert(line.before, "before"),
  };
}

export function measureIngredient(id: string, unit: string, line: Measurement) {
  if (line.large && unit !== "g" && unit !== "ml") throw new FieldIssue("quantity", "Usa unidades enteras.");
  const quantity = baseAmount(line.quantity, !!line.large, "quantity");
  const before = line.before === undefined ? undefined : baseAmount(line.before, !!line.large, "before");
  if (before !== undefined && before < quantity)
    throw new FieldIssue("before", "La cantidad inicial debe ser igual o mayor que la que aprovechas.");
  // Pick the closest representable withdrawal. Whole items round up in inventory:
  // 5 usable eggs out of 6 need 16% here, since 17% would withdraw 7 eggs.
  let waste = line.waste;
  if (before !== undefined) {
    const percent = (100 * (before - quantity)) / before;
    if (percent > 99)
      throw new FieldIssue("before", "La pérdida supera el 99 %. Comprueba las dos cantidades.");
    const lower = Math.floor(percent);
    const upper = Math.ceil(percent);
    const delta = (n: number) => Math.abs(grossAmount(quantity, unit, n) - before);
    waste = String(delta(lower) <= delta(upper) ? lower : upper);
  }
  const entry = readLine(false, id, String(quantity), waste);
  if (!("offer" in entry)) throw Error("Elige un ingrediente.");
  const gross = grossAmount(quantity, unit, entry.waste);
  return { entry, gross, approximate: before !== undefined && gross !== before };
}
