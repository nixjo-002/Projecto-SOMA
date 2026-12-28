// Copia de mobile/src/business/cashEntry.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { numberField } from "./model";
import type { Kind } from "./cash";

export function cashEntry(
  kind: Kind,
  amount: string,
  balance: number,
  available: number,
  remaining?: number,
  possibleDuplicate = false,
) {
  if (!amount.trim()) return {};
  try {
    const cents = numberField(amount, "Importe", true, 1, 100000000);
    if (remaining !== undefined && cents > remaining) throw Error("El abono supera la deuda.");
    if (kind === "withdrawal" && cents > balance) throw Error("El retiro supera el saldo.");
    const after = kind === "bill" ? balance : balance + (kind === "deposit" ? cents : -cents);
    return {
      cents,
      after,
      outstanding: remaining === undefined ? undefined : remaining - cents,
      review:
        possibleDuplicate || (kind === "withdrawal" && cents > available) || (after < 0 && after < balance),
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
