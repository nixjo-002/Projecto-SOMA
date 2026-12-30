import { BadRequestException } from '@nestjs/common';
import { fromCents, toCents } from '../common/money';

// El llamador conserva el bloqueo de la deuda hasta registrar también la salida bancaria.
// Sin expectedPending los clientes anteriores confirman el importe real (p. ej. un descuento).
export function remainingDebt(kind: string, pending: string, amount: number, expectedPending?: number) {
  if (expectedPending == null) return 0;
  if (kind !== 'expense') throw new BadRequestException('Solo puedes abonar a una deuda.');
  if (toCents(pending) !== toCents(expectedPending)) {
    throw new BadRequestException('El saldo pendiente cambió. Actualiza la agenda antes de pagar.');
  }
  const paid = toCents(amount);
  if (!Number.isSafeInteger(paid) || paid <= 0 || paid > toCents(pending)) {
    throw new BadRequestException('El abono debe ser positivo y no superar el saldo pendiente.');
  }
  return fromCents(toCents(pending) - paid);
}
