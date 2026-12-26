import type { Workshop } from "./model";
import { due } from "./orders";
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
  };
};
export type Bill = Entry & { remaining: number; due: string };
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
      .filter((e) => e.day.startsWith(month) && (e.kind === "expense" || e.kind === "bill"))
      .reduce((s, e) => s + e.cents, 0) ?? 0
  );
}
export function forecast(book: Book, data: Pick<Workshop, "stock" | "orders" | "offers" | "purchases">) {
  const plan = weekly(data, book.today);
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
  for (const i of plan.items) add(i.date, 0, i.cost);
  let balance = book.balance;
  const timeline = [...events.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((e) => {
      balance += e.incoming - e.outgoing;
      return { ...e, balance };
    });
  return { customers, bills, owed, available, plan, timeline, balance };
}
