import { expect, it } from "vitest";
import { retainCash, retainedSnapshot } from "./retention";

it("mantiene solo páginas visitadas y descarta la vista oculta al renovar los datos", () => {
  const data = {};
  expect(retainedSnapshot(false, data, null)).toBeNull();
  const seen = retainedSnapshot(true, data, null);
  expect(retainedSnapshot(false, data, seen)).toBe(data);
  expect(retainedSnapshot(false, {}, seen)).toBeNull();
});

it("libera Caja al acumular pedidos, entradas, cuentas o compras", () => {
  const cash = { entries: [], bills: [], balance: 0, days: [], today: "2026-12-31" };
  expect(retainCash({ orders: [], cash })).toBe(true);
  expect(retainCash({ orders: [], cash: { ...cash, entries: Array(40), paidPurchases: Array(1) } })).toBe(false);
  expect(retainCash({ orders: Array(20), cash: { ...cash, bills: Array(21) } })).toBe(false);
  expect(retainCash({ orders: [] })).toBe(false);
});
