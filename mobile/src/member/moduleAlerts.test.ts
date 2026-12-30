import { expect, it } from "vitest";
import { businessAlerts, financeAlerts, newAlerts, alertKeys } from "./moduleAlerts";
import type { Workshop } from "../business/model";
import type { MyFinance } from "./finance/types";

const day = "2026-12-31";
const sale = {
  quote: "q",
  cart: "cart",
  sale: 300,
  entries: [{ cents: 100 }],
  delivery: day + "T16:00",
  status: "ready",
};
const data = {
  orders: [
    sale,
    { ...sale, quote: "q2" },
    { ...sale, cart: null, status: "cancelled" },
    { ...sale, cart: "paid", status: "delivered", entries: [{ cents: 300 }] },
  ],
  stock: {
    lots: [
      { id: "expired", remaining: 50, expiry: "2026-11-30" },
      { id: "next", remaining: 1, expiry: "2027-01-01" },
      { id: "gone", remaining: 0, expiry: day },
    ],
  },
  offers: [{ id: "flour", size: 500, unit: "g", minimum: 10, name: "Harina" }],
  purchases: {},
  localCatalog: true,
  inquiryIds: ["web-cart"],
  cash: {
    bills: [
      { sequence: 4, due: day, remaining: 2 },
      { sequence: 5, due: "2027-01-01", remaining: 4 },
      { sequence: 6, due: day, remaining: 0 },
    ],
  },
} as unknown as Workshop;
it("agrupa ventas, conserva abonos y excluye cancelados, pagados y cuentas futuras", () => {
  const rows = businessAlerts(data, day);
  expect(rows.map((r) => [r.page, r.ids.length])).toEqual([
    ["catalog", 1],
    ["order/today", 1],
    ["order/collect", 1],
    ["cash/bills", 1],
    ["stock/expiry", 2],
    ["stock/restock", 1],
  ]);
});
it("oculta opciones apagadas y conserva entregas atrasadas aunque se haya aplazado el cobro", () => {
  const rows = businessAlerts(
    {
      ...data,
      orders: [{ ...data.orders[0], paymentDue: "2027-01-02" }],
      stock: { ...data.stock, inventoryMode: "off" },
      localCatalog: false,
      cash: undefined,
    },
    "2027-01-01",
  );
  expect(rows.map((r) => [r.page, r.ids.length])).toEqual([
    ["order", 1],
    ["order/collect", 0],
  ]);
});
it("respeta recordatorios aplazados y préstamos saldados, separa gastos e ingresos", () => {
  const finance = {
    obligations: [
      { id: "r", kind: "income", reminder_due: true, due_on: day },
      { id: "o", kind: "expense", reminder_due: false, due_on: day },
    ],
    loans: [
      { id: "l", outstanding_amount: "12", reminder_due: true },
      { id: "paid", outstanding_amount: "0", reminder_due: true },
      { id: "later", outstanding_amount: "7", reminder_due: false },
    ],
    plans: ["planned", "completed", "cancelled"].map((status) => ({
      id: "p",
      kind: "expense",
      planned_on: day,
      status,
    })),
  } as unknown as MyFinance;
  const rows = financeAlerts(finance, day);
  expect(rows.map((r) => r.ids)).toEqual([["plan/p/" + day], ["r/" + day], ["l/" + day]]);
  expect(newAlerts(rows, rows.flatMap(alertKeys), ["income", "loans"])).toEqual([]);
  expect(newAlerts(rows, [], ["loans"])).toEqual([rows[2]]);
  expect(newAlerts(rows, [], [])).toEqual([]);
});
it("explica el pedido web sin confundir centavos y dólares", () => {
  const [item] = businessAlerts(
    {
      ...data,
      products: [{ id: "cake", name: "Torta" }] as Workshop["products"],
      latestInquiry: {
        name: "Ana",
        product: "cake",
        quantity: 2,
        total: 3600,
        delivery: "2027-01-02",
        lines: 1,
      },
    },
    day,
  );
  expect(item.detail).toBe("Ana · 2 × Torta · $36.00 · Entrega el 2 ene");
});

it("avisa del vencimiento de una deuda sin convertir las metas en pagos", () => {
  const debt = { id: "d", kind: "expense", planned_on: day, amount: "40.11", description: "Curso", status: "planned" };
  const finance = {
    obligations: [], loans: [], plans: [debt],
    goals: { goals: [{ name: "Ahorro", target_on: day, target_amount: "100" }] },
  } as unknown as MyFinance;
  expect(financeAlerts(finance, "2026-12-30")[0].ids).toEqual([]);
  const due = financeAlerts(finance, day)[0];
  expect(due.ids).toEqual(["plan/d/" + day]);
  expect(due.page).toBe("agenda");
  expect(due.detail).toContain("Curso");
  debt.status = "completed";
  expect(financeAlerts(finance, day)[0].ids).toEqual([]);
});
