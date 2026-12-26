// Copia de mobile/src/business/cash.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import type { Workshop } from "./model";
import { due } from "./orders";
import { supplyOrders } from "./supplyOrders";
import { weekly } from "./planning";
export const kinds = {
  expense: "Gasto pagado",
  bill: "Cuenta por pagar",
  payment: "Abono a cuenta",
  withdrawal: "Retiro personal",
  deposit: "Aporte de capital",
  close: "Cierre mensual",
};
export type Kind = keyof typeof kinds;
type Entry = {
  supply?: number | null;
  sequence: number;
  day: string;
  label: string;
  kind: Kind;
  cents: number;
  due: string | null;
  bill: number | null;
  snapshot: null | {
    opening: number;
    incoming: number;
    outgoing: number;
    closing: number;
    expenses: number;
    measured: number;
    missing: number;
    profit: number;
    commercial?: number;
  };
};
export type Bill = Entry & { supplier?: string | null; item?: string | null; remaining: number; due: string };
export type Book = {
  entries: Entry[];
  bills: Bill[];
  balance: number;
  today: string;
  days: { day: string; incoming: number; outgoing: number }[];
};
export function monthlyExpenses(book: Book | undefined, month: string) {
  return (
    book?.entries
      .filter((e) => e.day.startsWith(month) && (e.kind === "expense" || (e.kind === "bill" && !e.supply)))
      .reduce((s, e) => s + e.cents, 0) ?? 0
  );
}
export function forecast(book: Book, data: Pick<Workshop, "stock" | "orders" | "offers" | "purchases">) {
  const estimate = weekly(data, book.today);
  // Un suministro posterior queda disponible para las siguientes preparaciones.
  const committed = new Map<string, { left: number; expected: string }>();
  const delays: { name: string; needed: string; expected: string; cost: number }[] = [];
  const purchases: { day: string; cost: number }[] = [];
  for (const order of supplyOrders(data)) {
    if (!order.left) continue;
    committed.set(order.offer, order);
    if (order.expected > estimate.end) continue;
    purchases.push({ day: order.expected, cost: order.left * order.item.cents });
  }
  for (const item of estimate.items) {
    const supply = committed.get(item.id);
    const needed = item.date < book.today ? book.today : item.date;
    let packs = item.packs;
    const unitPrice = item.cost / item.packs;
    if (supply?.left) {
      const matched = Math.min(supply.left, packs);
      if (supply.expected <= needed && supply.expected >= book.today) {
        supply.left -= matched;
        packs -= matched;
      } else {
        delays.push({ name: item.name, needed, expected: supply.expected, cost: matched * unitPrice });
      }
    }
    if (packs) purchases.push({ day: needed, cost: packs * unitPrice });
  }
  const plan = { ...estimate, total: purchases.reduce((sum, p) => sum + p.cost, 0) };
  const customers = data.orders
    .filter((o) => due(o) > 0)
    .sort((a, b) => a.delivery.localeCompare(b.delivery));
  const bills = [...book.bills].sort((a, b) => a.due.localeCompare(b.due));
  const owed = bills.reduce((s, b) => s + b.remaining, 0);
  const available = book.balance - owed - plan.total;
  const events = new Map<string, { day: string; incoming: number; outgoing: number }>();
  function add(date: string, incoming: number, outgoing: number) {
    const day = date < book.today ? book.today : date;
    if (day > plan.end) return;
    const line = events.get(day) ?? { day, incoming: 0, outgoing: 0 };
    line.incoming += incoming;
    line.outgoing += outgoing;
    events.set(day, line);
  }
  for (const o of customers) add(o.delivery.slice(0, 10), due(o), 0);
  for (const b of bills) add(b.due, 0, b.remaining);
  for (const i of purchases) add(i.day, 0, i.cost);
  let balance = book.balance;
  const timeline = [...events.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((e) => {
      const gap = e.outgoing ? Math.max(0, e.outgoing - balance) : 0;
      balance += e.incoming - e.outgoing;
      return { ...e, balance, gap };
    });
  return { customers, bills, owed, available, plan, timeline, balance, delays };
}
