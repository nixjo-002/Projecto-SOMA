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
