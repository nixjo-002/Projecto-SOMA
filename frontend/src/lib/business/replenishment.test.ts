// Copia de mobile/src/business/replenishment.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { netPurchases, type Stock } from "./inventory";
import { replenishment } from "./replenishment";
const today = "2026-12-29";
const offer = {
  id: "a",
  supplier: "Andes",
  name: "Cacao",
  unit: "g",
  size: 500,
  cents: 420,
  created_at: today,
  minimum: 10000,
};
const lot = { id: "l", offer: "a", recipe: null, remaining: 50000, value: 420, created: today };
const day = { total: 420, count: 1, items: [{ ...offer, gross: 400, packs: 1, cost: 420 }] };
const stock: Stock = {
  today,
  lots: [lot, { ...lot, id: "near", expiry: today }, { ...lot, id: "expired", expiry: "2026-12-28" }],
  events: [],
  version: 1,
};
it("consume primero el lote que vence hoy y descarta saldos caducados al proyectar", () => {
  const days = netPurchases({
    stock,
    purchases: { "2026-12-28": day, "2027-01-01": day, "2027-01-02": day },
  });
  expect(Object.values(days).map((d) => d.items[0].shortage)).toEqual([0, 0, 300]);
  expect(stock.lots[1].remaining).toBe(50000);
});
it("combina el mayor de la venta semanal y lo confirmado con la reserva mínima", () => {
  const data = {
    stock: { ...stock, usage: { a: 400000 } },
    offers: [offer],
    purchases: { [today]: day, "2027-01-01": day },
  };
  expect(replenishment(data, today)[0]).toMatchObject({
    available: 1000,
    weekly: 1000,
    booked: 800,
    packs: 1,
  });
  const order = { offer: "a", packs: 2, received: 1, number: 1, expected: "2027-01-04", cancelled: false };
  const project = (expected: string) =>
    replenishment({ ...data, stock: { ...data.stock, supplies: [{ ...order, expected }] } }, today)[0];
  expect(project(order.expected).packs).toBe(0);
  expect(project("2026-12-28").packs).toBe(1);
  expect(project("2027-01-05").packs).toBe(1);
});
it("respeta la oferta exacta y redondea el promedio de unidades hacia arriba", () => {
  const rows = replenishment(
    {
      stock: { ...stock, usage: { b: 500 } },
      offers: [{ ...offer, id: "b", unit: "u", size: 2, minimum: 100 }],
      purchases: {},
    },
    today,
  );
  expect(rows[0]).toMatchObject({ available: 0, low: true, weekly: 2, packs: 2 });
});
it("avisa si la entrega cubriría la semana pero llegaría después del pedido", () => {
  const order = { number: 1, offer: "a", packs: 1, received: 0, cancelled: false, expected: "2026-12-30" };
  const rows = replenishment(
    { stock: { ...stock, lots: [], supplies: [order] }, offers: [offer], purchases: { [today]: day } },
    today,
  );
  expect(rows[0]).toMatchObject({ packs: 0, beforeDelivery: today });
});

it("comparte los paquetes previstos y la reserva entre versiones sin duplicar la compra", () => {
  const current = { ...offer, id: "b" };
  const changed = { ...day.items[0], id: "b" };
  const input = {
    offers: [current, offer],
    stock: { ...stock, versions: { a: "b" }, lots: [lot], usage: { a: 200000, b: 200000 } },
    purchases: {
      [today]: { ...day, items: [day.items[0], changed] },
      "2026-12-30": { ...day, items: [{ ...changed, gross: 200 }] },
    },
  };
  const days = netPurchases(input);
  expect(days[today].items).toMatchObject([{ id: "b", shortage: 300, packs: 1 }]);
  expect(days["2026-12-30"].total).toBe(0);
  expect(replenishment(input, today)).toMatchObject([
    { available: 500, weekly: 1000, booked: 1000, minimum: 100, packs: 2 },
  ]);
});

it("mantiene las dos órdenes históricas abiertas antes de agrupar las versiones", () => {
  const order = { number: 1, offer: "a", packs: 1, received: 0, cancelled: false, expected: today };
  const rows = replenishment({
    stock: {
      ...stock, versions: { a: "b" }, lots: [],
      supplies: [order, { ...order, number: 2, offer: "b" }],
    },
    offers: [offer, { ...offer, id: "b" }],
    purchases: { [today]: { ...day, items: [{ ...day.items[0], gross: 900 }] } },
  }, today);
  expect(rows).toMatchObject([{ arriving: 2, packs: 0, orderCount: 2 }]);
});
