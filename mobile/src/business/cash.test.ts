import { it, expect } from "vitest";
import {
  unlinkedExpenses,
  payableExtras,
  recentCashDays,
  receivables,
  cashPeriod,
  forecast,
  monthlyExpenses,
  type Book,
} from "./cash";
import type { Order } from "./orders";

const entry = {
  sequence: 1,
  day: "2026-12-25",
  label: "Luz",
  kind: "bill" as const,
  cents: 150,
  due: "2026-12-24",
  bill: null,
  snapshot: null,
};
const book: Book = {
  today: "2026-12-25",
  balance: 130,
  days: [],
  entries: [
    entry,
    { ...entry, sequence: 2, kind: "payment", bill: 1, cents: 50 },
    { ...entry, sequence: 3, kind: "withdrawal" },
    { ...entry, sequence: 4, kind: "expense", cents: 80 },
  ],
  bills: [{ ...entry, remaining: 100 }],
};
it("reconoce la factura completa y excluye abonos y retiros del gasto", () => {
  expect(monthlyExpenses(book, "2026-12")).toBe(230);
  expect(monthlyExpenses(book, "2027-01")).toBe(0);
});
it("arrastra deudas vencidas, resta anticipos y cubre compras antes de retirar", () => {
  const order = {
    status: "confirmed",
    delivery: "2026-12-30T16:00",
    starts: "2026-12-30T15:00",
    sale: 3950,
    entries: [{ cents: 1000 }],
  } as Order;
  const stock = { version: 0, lots: [], events: [] };
  const item = {
    id: "a",
    size: 1000,
    unit: "g",
    name: "Harina",
    supplier: "Sol",
    packs: 1,
    cost: 1520,
    gross: 500,
  };
  const purchases = { "2026-12-30": { items: [item], count: 1, total: 1520 } };
  const result = forecast(book, {
    stock,
    purchases,
    offers: [],
    orders: [
      order,
      { ...order, status: "cancelled" },
      { ...order, delivery: "2027-01-01T15:00" },
      { ...order, status: "delivered", sale: 4400, delivery: "2026-12-26T11:00" },
    ],
  });
  expect(result.available).toBe(-1490);
  expect(result.timeline).toMatchObject([
    { day: book.today, incoming: 3400, outgoing: 100, balance: 3430 },
    { day: "2026-12-30", incoming: 2950, outgoing: 1520, balance: 4860 },
  ]);
  expect(result.customers).toHaveLength(3);
  expect(result.balance).toBe(4860);
});

it("no reconoce la deuda de inventario como un segundo gasto", () => {
  expect(monthlyExpenses({ ...book, entries: [{ ...entry, supply: 4 }] }, "2026-12")).toBe(0);
});
it("reserva las órdenes parciales una sola vez y excluye lo cancelado", () => {
  const item = {
    id: "a",
    size: 500,
    unit: "g",
    name: "Cacao",
    supplier: "Sol",
    packs: 1,
    cost: 400,
    gross: 300,
  };
  const supply = { number: 1, offer: "a", expected: "2026-12-26", packs: 3, received: 1, cancelled: false };
  const data = {
    orders: [],
    offers: [{ ...item, cents: 400, created_at: "2026-12-25" }],
    stock: { version: 1, lots: [], events: [], supplies: [supply] },
    purchases: { "2026-12-28": { items: [item], count: 1, total: 400 } },
  };
  const result = forecast(book, data);
  expect(result.plan.total).toBe(800);
  expect(result.timeline.at(-1)).toMatchObject({ day: supply.expected, outgoing: 800 });
  expect(forecast(book, { ...data, purchases: {} }).plan.total).toBe(800);
  supply.cancelled = true;
  expect(forecast(book, data).plan.total).toBe(400);
});

it("separa la compra urgente del suministro tardío y libera la reserva si llega a tiempo", () => {
  const item = {
    id: "a",
    name: "Harina",
    supplier: "Sol",
    size: 1000,
    unit: "g",
    gross: 500,
    packs: 1,
    cost: 600,
  };
  const supply = { number: 1, offer: "a", expected: "2026-12-30", packs: 1, received: 0, cancelled: false };
  const data = {
    orders: [
      {
        quote: "q",
        customer: "c",
        product: "Pan",
        quantity: 1,
        notes: "",
        finishes: "2026-12-27T10:00",
        buffer: 60,
        status: "confirmed",
        starts: "2026-12-27T09:00",
        delivery: "2026-12-27T11:00",
        sale: 1000,
        entries: [],
      } satisfies Order,
    ],
    stock: { version: 1, lots: [], events: [], supplies: [supply] },
    offers: [{ ...item, cents: 600, created_at: book.today }],
    purchases: { "2026-12-27": { items: [item], total: 600, count: 1 } },
  };
  const cash = { ...book, balance: 500, bills: [] };
  const result = forecast(cash, data);
  expect(result.delays).toMatchObject([{ name: "Harina", needed: "2026-12-27", cost: 600 }]);
  expect(result.timeline).toMatchObject([
    { outgoing: 600, gap: 100 },
    { outgoing: 600, balance: 300 },
  ]);
  expect(supply.packs).toBe(1);
  supply.expected = "2026-12-27";
  expect(forecast(cash, data)).toMatchObject({ delays: [], plan: { total: 600 }, balance: 900 });
});

it("separa el saldo inicial de lo que entró y salió durante el mes sin contar las cuentas pendientes", () => {
  const ledger: Book = {
    ...book,
    days: [
      { day: "2026-11-30", incoming: 1000, outgoing: 400 },
      {
        day: "2026-12-01",
        incoming: 2600,
        outgoing: 300,
        movements: { deposit: 2000, collection: 600, purchase: -300 },
      },
      { day: "2026-12-26", incoming: 0, outgoing: 300, movements: { payment: -200, expense: -100 } },
      { day: "2027-01-01", incoming: 100, outgoing: 0 },
    ],
  };
  expect(cashPeriod(ledger, "2026-12")).toMatchObject({
    opening: 600,
    incoming: 2600,
    outgoing: 600,
    change: 2000,
    closing: 2600,
    movements: { payment: -200, purchase: -300 },
  });
  expect(cashPeriod(ledger, "2026-12-26")).toMatchObject({ opening: 2900, change: -300, closing: 2600 });
  expect(cashPeriod(ledger, "2026-12-02")).toMatchObject({ opening: 2900, change: 0, closing: 2900 });
});

it("separa pedidos futuros y entregas anticipadas sin aumentar la caja real", () => {
  const order = {
    delivery: "2027-02-12T16:00",
    starts: "2027-02-12T15:00",
    sale: 1800,
    entries: [{ cents: 600 }],
    status: "delivered",
  } as Order;
  const f = forecast(
    { ...book, balance: 2000, bills: [{ ...entry, remaining: 300, due: "2027-02-15" }] },
    {
      stock: { version: 0, lots: [], events: [] },
      offers: [],
      purchases: {},
      orders: [
        order,
        { ...order, status: "confirmed", sale: 600, entries: [] },
        { ...order, status: "cancelled" },
      ],
    },
  );
  expect(f).toMatchObject({ outstanding: 1200, expected: 600, available: 1700, balance: 3200 });
  expect(f.timeline).toMatchObject([{ day: book.today, incoming: 1200, outgoing: 0 }]);
});

it("proyecta solo el saldo en la fecha acordada y conserva la caja real", () => {
  const line = {
    status: "delivered",
    starts: "2026-12-26T14:00",
    sale: 900,
    entries: [{ cents: 400 }],
    delivery: "2026-12-24T13:00",
    paymentDue: "2026-12-29",
    cart: "A",
  } as Order;
  const f = forecast(
    { ...book, bills: [] },
    {
      stock: { version: 0, lots: [], events: [] },
      offers: [],
      purchases: {},
      orders: [
        line,
        { ...line, sale: 700 },
        { ...line, sale: 400 },
        { ...line, cart: "B", paymentDue: "2027-02-01" },
        { ...line, cart: "C", paymentDue: "2026-12-24" },
        { ...line, cart: "D", status: "cancelled" },
        { ...line, cart: "E", status: "confirmed", delivery: "2026-12-26T15:00", paymentDue: "2026-12-30" },
      ],
    },
  );
  expect(receivables(f.customers).map((r) => r.balance)).toEqual([500, 800, 500, 500]);
  expect(f).toMatchObject({ outstanding: 1800, expected: 500, available: 130, balance: 1930 });
  expect(f.timeline).toMatchObject([
    { day: book.today, incoming: 500 },
    { day: "2026-12-29", incoming: 800 },
    { day: "2026-12-30", incoming: 500 },
  ]);
});
it("incluye hoy y seis fechas anteriores sin sumar movimientos futuros o más antiguos", () => {
  const days = recentCashDays({
    today: "2027-01-02",
    days: [
      { day: "2027-01-03", incoming: 1, outgoing: 1 },
      { day: "2026-12-26", incoming: 1, outgoing: 1 },
      { day: "2026-12-27", incoming: 550, outgoing: 0 },
      { day: "2027-01-02", incoming: 0, outgoing: 300 },
    ],
  });
  expect(days).toHaveLength(7);
  expect(days[0]).toEqual({ day: "2026-12-27", incoming: 550, outgoing: 0 });
  expect(days[5]).toEqual({ day: "2027-01-01", incoming: 0, outgoing: 0 });
  expect(days[6]).toEqual({ day: "2027-01-02", incoming: 0, outgoing: 300 });
  expect(days.reduce((n, d) => n + d.incoming - d.outgoing, 0)).toBe(250);
});
it("mantiene saldo negativo en un día sin actividad y respeta el día bisiesto", () => {
  const input = { ...book, today: "2028-03-01", days: [{ day: "2028-02-29", incoming: 50, outgoing: 100 }] };
  expect(recentCashDays(input)[5].day).toBe("2028-02-29");
  expect(cashPeriod(input, input.today)).toMatchObject({ opening: -50, closing: -50, change: 0 });
});

it("un pago vinculado sale de caja sin volver a restarlo de la ganancia", () => {
  const order = {
    quote: "abc",
    customer: "x",
    product: "Torta",
    delivery: "2026-12-25T12:00",
    status: "delivered",
    production: { result: { extraCost: 300 } },
  } as Order;
  const data = { orders: [order], quotes: [], customers: [{ id: "x", name: "Ana", phone: "" }] };
  expect(payableExtras(book, data)).toMatchObject([{ key: "abc", cents: 300 }]);
  const expense = { ...entry, kind: "expense" as const, cents: 300 };
  const paid = {
    ...book,
    entries: [
      { ...expense, extraQuote: "abc" },
      { ...expense, sequence: 2 },
    ],
  };
  expect(payableExtras(paid, data)).toEqual([]);
  const partial = { ...book, entries: [{ ...expense, cents: 100, extraQuote: "abc" }, { ...expense, sequence: 2 }] };
  expect(payableExtras(partial, data)).toMatchObject([{ key: "abc", cents: 200 }]);
  expect(unlinkedExpenses(partial).map((e) => e.sequence)).toEqual([2]);
  expect(unlinkedExpenses({...partial, entries: [...partial.entries, {...expense, label:"2026-12", kind:"close"}]})).toEqual([]);
  expect(monthlyExpenses(paid, "2026-12")).toBe(300);
});

it.each([
  ["2026-12-26", "2026-12-28"],
  ["2026-12-27", "2026-12-28"],
  ["2026-12-27", "2026-12-26"],
])("usa la entrega a tiempo aunque exista otra atrasada (%s y %s)", (first, second) => {
  const item = { id: "a", name: "Harina", supplier: "Sol", size: 1000, unit: "g", gross: 500, packs: 1, cost: 600 };
  const supplies = [first, second].map((expected, i) => ({
    number: i + 1, offer: item.id, expected, packs: 1, received: 0, cancelled: false,
  }));
  const cash = { ...book, today: "2026-12-27", balance: 3000, bills: [] };
  const data = {
    orders: [],
    stock: { version: 3, lots: [], events: [], supplies },
    offers: [{ ...item, cents: 600, created_at: "2026-12-20" }],
    purchases: { "2026-12-29": { items: [item], total: 600, count: 1 } },
  };
  const overdue = supplies.some((s) => s.expected < cash.today);
  expect(forecast(cash, data)).toMatchObject({
    plan: { total: 1200 }, balance: 1800,
    delays: overdue ? [{ expected: "2026-12-26", cost: 0 }] : [],
  });
  const larger = { ...item, gross: 2500, packs: 3, cost: 1800 };
  const shortage = forecast(cash, { ...data, purchases: { "2026-12-29": { items: [larger], total: 1800, count: 1 } } });
  expect(shortage.plan.total).toBe(overdue ? 2400 : 1800);
  expect(shortage.delays).toHaveLength(overdue ? 1 : 0);
});
