import { expect, it } from "vitest";
import { retainCash, retainedSnapshot, retainInventory, retainOrders, workspacePage } from "./retention";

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

it("distingue accesos directos de las pestañas normales", () => {
  expect(workspacePage("order", "balances", "order")).toBe("balances");
  expect(workspacePage("order", "order/collect", "order")).toBe("order/collect");
  expect(workspacePage("stock", "stock/opening", "stock")).toBe("stock/opening");
  expect(workspacePage("cash", "cash", "order")).toBe("order");
  expect(workspacePage(undefined, "results", "stock")).toBe("stock");
});

it("limita las vistas ocultas y respeta el inventario desactivado", () => {
  const stock = { version: 1, lots: Array(20), events: Array(12) };
  expect(retainInventory(stock)).toBe(true);
  expect(retainInventory({ ...stock, inventoryMode: "off" })).toBe(false);
  expect(retainInventory({ ...stock, events: Array(13) })).toBe(false);
  expect(retainOrders({ orders: Array(24) })).toBe(true);
  expect(retainOrders({ orders: Array(25) })).toBe(false);
});
