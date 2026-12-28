import type { Workshop } from "./model";
import type { Order } from "./orders";

export type PaymentData = Pick<Workshop, "orders" | "customers" | "salePayments">;

export function paymentLabel(entry: Order["entries"][number]) {
  if (entry.cents > 0) return "Cobro";
  if (entry.commercial) return "Reembolso definitivo";
  if (entry.correction == null) return "Salida sin motivo registrado";
  return entry.correction ? "Corrección" : "Devolución";
}

export function cashPayments(data: PaymentData, start: string, end: string, refunds: boolean) {
  const names = new Map(data.customers.map((c) => [c.id, c.name]));
  const carts = new Map<string, Order[]>();
  const inside = (e: Order["entries"][number]) =>
    (refunds ? e.cents < 0 : e.cents > 0) && e.created.slice(0, 10) >= start && e.created.slice(0, 10) <= end;
  function row(order: Order, entry: Order["entries"][number], lines = [order]) {
    return {
      order,
      entry,
      customer: names.get(order.customer) || "Venta sin nombre",
      products: lines.map((line) => line.quantity + " × " + line.product).join(" · "),
    };
  }
  const rows = data.orders.flatMap((order) => {
    if (order.cart) {
      const lines = carts.get(order.cart) ?? [];
      lines.push(order);
      carts.set(order.cart, lines);
      return [];
    }
    return order.entries.filter(inside).map((entry) => row(order, entry));
  });
  // Un pago de una venta se reparte entre sus productos en el libro de caja.
  const payments = new Map<string, Order["entries"]>();
  for (const payment of data.salePayments ?? []) {
    if (!inside(payment)) continue;
    const list = payments.get(payment.cart) ?? [];
    list.push(payment);
    payments.set(payment.cart, list);
  }
  for (const [cart, lines] of carts) {
    const receipts = payments.get(cart) ?? [];
    const parts = lines.flatMap((line) => line.entries.filter(inside));
    if (!parts.length) continue;
    const sum = (entries: Order["entries"], method: string) =>
      entries.reduce((total, e) => total + (e.method === method ? e.cents : 0), 0);
    if (["cash", "transfer"].every((method) => sum(receipts, method) === sum(parts, method))) {
      for (const payment of receipts) rows.push(row(lines[0], payment, lines));
    } else {
      for (const line of lines) for (const entry of line.entries.filter(inside)) rows.push(row(line, entry));
    }
  }
  rows.sort((a, b) => b.entry.created.localeCompare(a.entry.created) || b.entry.sequence - a.entry.sequence);
  let cash = 0,
    transfer = 0;
  for (const { entry } of rows) {
    if (entry.method === "cash") cash += entry.cents;
    else transfer += entry.cents;
  }
  return { rows, cash, transfer };
}

export function correctionBalance(
  entries: readonly { method: string; cents: number }[],
  preferred: "cash" | "transfer",
) {
  const net = { cash: 0, transfer: 0 };
  for (const entry of entries) {
    if (entry.method === "cash" || entry.method === "transfer") net[entry.method] += entry.cents;
  }
  const mixed = net.cash > 0 && net.transfer > 0;
  const method = mixed ? preferred : net.cash > 0 ? "cash" : "transfer";
  return { method, mixed, limit: Math.max(0, Math.min(net.cash + net.transfer, net[method])) };
}
