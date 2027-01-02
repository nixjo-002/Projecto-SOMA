import { parseAmount } from "./input";
import type { SomaFundView } from "./types";

type Sources = NonNullable<SomaFundView["sources"]>;
export function fullAmounts(sources: Sources) {
  return Object.fromEntries(sources.map(s => [s.id, s.available.toFixed(2)]));
}

export function withdrawal(sources: Sources, amounts: Record<string, string>, available: number) {
  const parts: { groupId: string; amount: number }[] = [];
  const errors: Record<string, string> = {};
  let cents = 0;
  for (const source of sources) {
    const text = amounts[source.id]?.trim() ?? "";
    if (/^0{1,8}([.,]0{1,2})?$/.test(text)) continue;
    const amount = parseAmount(text);
    if (!amount) errors[source.id] = "Escribe un monto válido o 0 para excluir el grupo.";
    else if (amount > source.available) errors[source.id] = "Supera el saldo de este grupo.";
    else {
      parts.push({ groupId: source.id, amount });
      cents += Math.round(amount * 100);
    }
  }
  const total = cents / 100;
  const invalid = Object.keys(errors).length > 0;
  const error = invalid ? "" : !total ? "Incluye al menos un grupo con un monto mayor que cero."
    : total > available ? "El total supera el saldo de Fondos de SOMA." : "";
  return { parts, total: invalid ? null : total, errors, error, valid: !invalid && !error };
}
