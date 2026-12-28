// Copia de mobile/src/business/customerAccount.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez.
import { collectionDay, due, paid, type Order } from "./orders";
import { saleRows } from "./sales";

export function customerAccount(lines: Order[], today: string) {
  let purchased = 0,
    received = 0,
    outstanding = 0,
    overdue = 0,
    todayDue = 0;
  const days = new Map<string, number>();
  for (const order of lines) {
    if (order.status === "cancelled") continue;
    if (order.status === "delivered") purchased += order.sale;
    received += paid(order);
    const balance = due(order);
    if (balance <= 0) continue;
    outstanding += balance;
    if (!order.paymentDue) continue;
    if (order.paymentDue < today) overdue += balance;
    else if (order.paymentDue === today) todayDue += balance;
    else days.set(order.paymentDue, (days.get(order.paymentDue) ?? 0) + balance);
  }
  const first = [...days.keys()].sort()[0];
  const pending = saleRows(lines.filter((o) => due(o) > 0)).sort((a, b) =>
    collectionDay(a, today).localeCompare(collectionDay(b, today)),
  );
  return {
    purchased,
    received,
    outstanding,
    overdue,
    todayDue,
    next: first ? { day: first, amount: days.get(first)! } : null,
    pending,
    history: saleRows(lines).sort((a, b) => b.delivery.localeCompare(a.delivery)),
  };
}
