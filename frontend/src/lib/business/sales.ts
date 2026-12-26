// Copia de mobile/src/business/sales.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { money, type Workshop } from "./model";
type Inquiry = unknown;
import { when, paid, type Order } from "./orders";

export type SaleTask = {
  kind: "sale";
  cart: string;
  draft?: { lines: Workshop["quotes"]; request: Inquiry };
};
export type Payment = {
  cart: string;
  sequence: number;
  cents: number;
  method: "cash" | "transfer";
  reference: string;
  created: string;
  pictured: boolean;
};
export function saleTotals(lines: Order[]) {
  const net = lines.reduce((sum, l) => sum + l.sale, 0);
  const received = lines.reduce((sum, l) => sum + paid(l), 0);
  const discount = lines.reduce((sum, l) => sum + (l.discount ?? 0), 0);
  const closed = lines.every((l) => !!l.production?.result);
  const cost = lines.reduce((sum, l) => sum + (l.production?.result?.total ?? l.estimated ?? 0), 0);
  const cancelled = lines.every((l) => l.status === "cancelled");
  return {
    gross: net + discount,
    net,
    discount,
    received,
    due: cancelled ? 0 : net - received,
    cost,
    closed,
    cancelled,
    profit: net - cost,
  };
}
export function saleRows(orders: Order[]) {
  const seen = new Set<string>();
  return orders.filter((o) => {
    if (!o.cart) return true;
    if (seen.has(o.cart)) return false;
    seen.add(o.cart);
    return true;
  });
}

// Reconstruir el saldo al emitir el recibo, incluso si hubo movimientos posteriores.
export function paymentReceipt(
  shop: string,
  customer: string,
  lines: Order[],
  entries: Payment[],
  entry: Payment,
) {
  const sale = saleTotals(lines);
  const collected = entries.filter((e) => e.sequence <= entry.sequence).reduce((s, e) => s + e.cents, 0);
  return [
    shop,
    (entry.cents > 0 ? "Recibo de pago" : "Recibo de devolución") +
      " · " +
      entry.cart.slice(0, 8).toUpperCase() +
      "-" +
      entry.sequence,
    when(entry.created) + " · Ecuador",
    customer,
    "",
    ...lines.map((l) => l.quantity + " × " + l.product + " · " + money(l.sale)),
    "Total de la venta · " + money(sale.net),
    sale.discount ? "Descuento incluido · " + money(sale.discount) : "",
    "",
    (entry.method === "transfer" ? "Transferencia" : "Efectivo") + " · " + money(Math.abs(entry.cents)),
    "Saldo tras el movimiento · " + money(sale.net - collected),
    "",
    "Registro interno de pago",
  ].join("\n");
}
