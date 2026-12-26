// Copia de mobile/src/business/cash.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { forecast, monthlyExpenses, type Book } from "./cash";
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
  expect(result.timeline.map((t) => t.balance)).toEqual([30, 3430, 4860]);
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
