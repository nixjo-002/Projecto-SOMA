import { stockId } from "./inventory";
import type { Workshop } from "./model";
import { collectionDay, due, type Order } from "./orders";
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
  extraQuote?: string | null;
  invoice?: string;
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
export const cashSources = {
  collection: "Cobros a clientes",
  deposit: "Aportes de capital",
  purchase: "Pagos al recibir compras",
  payment: "Abonos a cuentas",
  expense: "Gastos pagados",
  refund: "Devoluciones a clientes",
  withdrawal: "Retiros personales",
};
type Movements = Partial<Record<keyof typeof cashSources, number>>;
export type Book = {
  paidPurchases?: {
    version: number;
    day: string;
    name: string;
    supplier: string | null;
    invoice: string | null;
    cents: number;
  }[];
  entries: Entry[];
  bills: Bill[];
  balance: number;
  today: string;
  days: { day: string; incoming: number; outgoing: number; movements?: Movements }[];
};
export function cashPeriod(book: Book, period: string, end?: string) {
  let opening = 0,
    incoming = 0,
    outgoing = 0;
  const movements: Movements = {};
  for (const day of book.days) {
    if (day.day < period) opening += day.incoming - day.outgoing;
    if (end ? day.day < period || day.day > end : !day.day.startsWith(period)) continue;
    incoming += day.incoming;
    outgoing += day.outgoing;
    for (const key of Object.keys(cashSources) as (keyof typeof cashSources)[]) {
      const amount = day.movements?.[key];
      if (amount) movements[key] = (movements[key] ?? 0) + amount;
    }
  }
  return {
    opening,
    incoming,
    outgoing,
    change: incoming - outgoing,
    closing: opening + incoming - outgoing,
    movements,
  };
}

export function unlinkedExpenses(book: Book) {
  const closed = book.entries.reduce((last,e) => e.kind === "close" && e.label > last ? e.label : last, "");
  return book.entries.filter(e => e.kind === "expense" && !e.extraQuote && e.day.slice(0,7) > closed).reverse();
}

export function payableExtras(book: Book, data: Pick<Workshop, "orders" | "quotes" | "customers">) {
  const paid = new Map<string,number>();
  for (const e of book.entries) if (e.extraQuote) paid.set(e.extraQuote,(paid.get(e.extraQuote) ?? 0)+e.cents);
  const clients = new Map(data.customers.map((c) => [c.id, c.name]));
  const names = new Map(data.quotes.map((q) => [q.id, q.snapshot.extra?.name]));
  return data.orders.flatMap((o) => {
    const cents = (o.production?.result?.extraCost ?? 0) - (paid.get(o.quote) ?? 0);
    if (cents <= 0 || !["ready", "delivered", "cancelled"].includes(o.status)) return [];
    const date = o.delivery.slice(0, 10).split("-").reverse().join("/");
    const title = names.get(o.quote) ?? "Adicional";
    const client = clients.get(o.customer) ?? "Pedido";
    return [
      {
        key: o.quote,
        label: [title, client, o.product, date, o.delivery.slice(11, 16)].join(" · "),
        cents,
      },
    ];
  });
}

export function monthlyExpenses(book: Book | undefined, month: string) {
  return (
    book?.entries
      .filter(
        (e) =>
          e.day.startsWith(month) &&
          ((e.kind === "expense" && !e.extraQuote) || (e.kind === "bill" && !e.supply && !e.invoice)),
      )
      .reduce((s, e) => s + e.cents, 0) ?? 0
  );
}
export function forecast(book: Book, data: Pick<Workshop, "stock" | "orders" | "offers" | "purchases">) {
  const estimate = weekly(data, book.today);
  // Un suministro posterior queda disponible para las siguientes preparaciones.
  const committed = new Map<string, { left: number; expected: string }[]>();
  const delays: { name: string; needed: string; expected: string; cost: number }[] = [];
  const purchases: { day: string; cost: number }[] = [];
  for (const order of supplyOrders(data)) {
    if (!order.left) continue;
    const id = stockId(data.stock, order.offer);
    const entries = committed.get(id) ?? [];
    entries.push(order);
    committed.set(id, entries);
    if (order.expected > estimate.end) continue;
    purchases.push({ day: order.expected, cost: order.left * order.item.cents });
  }
  for (const item of estimate.items) {
    const supplies = committed.get(item.id) ?? [];
    const needed = item.date < book.today ? book.today : item.date;
    let packs = item.packs;
    const unitPrice = item.cost / item.packs;
    // Una entrega atrasada no impide usar otra que sí llega a tiempo.
    let delayed = 0;
    let expected: string | undefined;
    for (const supply of supplies) {
      if (!packs) break;
      if (!supply.left) continue;
      if (supply.expected < book.today || supply.expected > needed) {
        delayed += supply.left;
        expected ??= supply.expected;
        continue;
      }
      const matched = Math.min(supply.left, packs);
      supply.left -= matched;
      packs -= matched;
    }
    if (packs) purchases.push({ day: needed, cost: packs * unitPrice });
    if (expected && (packs || expected < book.today)) {
      delays.push({ name: item.name, needed, expected, cost: Math.min(packs, delayed) * unitPrice });
    }
  }
  const plan = { ...estimate, total: purchases.reduce((sum, p) => sum + p.cost, 0) };
  const customers = data.orders
    .filter((o) => due(o) > 0)
    .sort((a, b) => collectionDay(a, book.today).localeCompare(collectionDay(b, book.today)));
  const delivered = customers.filter((o) => o.status === "delivered");
  const upcoming = customers.filter((o) => o.status !== "delivered");
  const outstanding = delivered.reduce((sum, o) => sum + due(o), 0);
  const expected = upcoming.reduce((sum, o) => sum + due(o), 0);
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
  for (const o of customers) add(collectionDay(o, book.today), due(o), 0);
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
  return {
    customers,
    delivered,
    upcoming,
    outstanding,
    expected,
    bills,
    owed,
    available,
    plan,
    timeline,
    balance,
    delays,
  };
}

export function receivables(customers: Order[]) {
  const rows: { order: Order; balance: number }[] = [];
  const carts = new Map<string, (typeof rows)[number]>();
  for (const order of customers) {
    const current = order.cart && carts.get(order.cart);
    if (current) current.balance += due(order);
    else {
      const row = { order, balance: due(order) };
      rows.push(row);
      if (order.cart) carts.set(order.cart, row);
    }
  }
  return rows;
}

// Seven local calendar dates. Keep calendar arithmetic independent of the phone's time zone.
export function recentCashDays(book: Pick<Book, "days" | "today">) {
  const end = Date.parse(book.today + "T00:00:00Z");
  const days = Array.from({ length: 7 }, (_, index) => ({
    day: new Date(end - (6 - index) * 86400000).toISOString().slice(0, 10),
    incoming: 0,
    outgoing: 0,
  }));
  const byDay = new Map(days.map((row) => [row.day, row]));
  for (const item of book.days) {
    const row = byDay.get(item.day);
    if (row) {
      row.incoming += item.incoming;
      row.outgoing += item.outgoing;
    }
  }
  return days;
}
