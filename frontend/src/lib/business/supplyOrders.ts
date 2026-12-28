// Copia de mobile/src/business/supplyOrders.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { numberField, type Workshop } from "./model";
export type SupplyOrder = {
  number: number;
  offer: string;
  expected: string;
  packs: number;
  received: number;
  cancelled: boolean;
};
export function pending(o: SupplyOrder) {
  return o.cancelled ? 0 : o.packs - o.received;
}
export function supplyOrders(data: Pick<Workshop, "stock" | "offers" | "cash">) {
  const offers = new Map(data.offers.map((o) => [o.id, o]));
  const debts = new Map<number, number>();
  for (const bill of data.cash?.bills ?? [])
    if (bill.supply) debts.set(bill.supply, (debts.get(bill.supply) ?? 0) + bill.remaining);
  return (data.stock.supplies ?? [])
    .flatMap((order) => {
      const item = offers.get(order.offer);
      return item ? [{ ...order, item, left: pending(order), debt: debts.get(order.number) ?? 0 }] : [];
    })
    .sort(
      (a, b) =>
        Number(!!b.left) - Number(!!a.left) ||
        (a.left ? a.expected.localeCompare(b.expected) : b.number - a.number),
    );
}

export type PurchasePayment = { mode: "full" | "partial" | "credit"; amount: string; due: string };
export function splitPurchase(cents: number, payment: PurchasePayment) {
  if (payment.mode === "full") return { paid: cents, remaining: 0, due: undefined };
  const paid = payment.mode === "credit" ? 0 : numberField(payment.amount, "Abono", true, 0, 1e10);
  if (payment.mode === "partial" && (!paid || paid >= cents))
    throw Error("El abono debe ser mayor que cero y menor que el total. Para pagar todo, elige Contado.");
  if (cents - paid > 100000000) throw Error("El saldo supera el máximo por cuenta.");
  if (!payment.due) throw Error("Elige la fecha de pago acordada con el proveedor.");
  return { paid, remaining: cents - paid, due: payment.due };
}
