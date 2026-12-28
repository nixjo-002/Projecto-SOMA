// Copia de mobile/src/business/planning.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import {
  monthlyResult,
  purchaseForRun,
  priceIndex,
  purchaseOptions,
  bestPack,
  breakEven,
  weekly,
  review,
} from "./planning";
import type { Order } from "./orders";

it("redondea la meta hacia arriba e incluye bajas y cancelaciones una vez", () => {
  const r = { measured: 1000, profit: 300, losses: 50, cancelledCost: 51 };
  expect(breakEven(r, 300)).toEqual({ target: 1337, remaining: 337, balance: -101 });
  expect(breakEven(r, 0)?.remaining).toBe(0);
  expect(breakEven({ ...r, profit: 0 }, 300)).toBeNull();
  expect(breakEven({ ...r, profit: -5 }, 300)).toBeNull();
});
it("revisa la última versión y redondea el mínimo unitario", () => {
  const p = {
    id: "a",
    family: "a",
    name: "Pan",
    price: 100,
    revision: 2,
    recipe: "x",
    pictured: false,
    packaging: 0,
    portions: 1,
  };
  const data = {
    products: [p, { ...p, revision: 1, id: "b" }, { ...p, id: "c", family: "c", recipe: null }],
    priceReview: [{ id: "a", quantity: 3, cost: 301, original: 200 }],
  };
  expect(review(data, 30)).toMatchObject({ missing: 1, lines: [{ suggested: 144, profit: -1 }] });
  expect(review(data, 0).lines[0].suggested).toBe(101);
});
it("descarta ofertas antiguas y compara envases completos en la misma unidad", () => {
  const o = {
    id: "a",
    name: "Cacao",
    unit: "g",
    size: 500,
    cents: 500,
    supplier: "A",
    created_at: "2026-12-25",
  };
  const offers = [
    o,
    { ...o, cents: 5, created_at: "2026-12-01" },
    { ...o, unit: "ml", cents: 1 },
    { ...o, supplier: "B", size: 1000, cents: 800 },
  ];
  expect(bestPack(offers, "cacao", "g", 400)?.supplier).toBe("A");
  expect(bestPack(offers, "Cacao", "g", 501)?.supplier).toBe("B");
});
it("incluye atrasos y el séptimo día al cambiar de año, excluye lo iniciado", () => {
  const orders = ["2026-12-27", "2027-01-04", "2027-01-05", "2026-12-31"].map(
    (starts, i) => ({ starts, status: i === 3 ? "preparing" : "confirmed" }) as Order,
  );
  const result = weekly(
    { orders, offers: [], purchases: {}, stock: { lots: [], events: [], version: 1 } },
    "2026-12-29",
  );
  expect(result.work).toEqual(orders.slice(0, 2));
});

it("compara el faltante real, mantiene la oferta del pedido y actualiza su presupuesto", () => {
  const original = {
    id: "old",
    name: "Cacao",
    unit: "g",
    supplier: "A",
    size: 1000,
    cents: 800,
    created_at: "2026-12-01",
  };
  const offers = [
    original,
    { ...original, id: "new", supplier: "a", cents: 950, created_at: "2026-12-02" },
    { ...original, id: "small", size: 250, supplier: "B", cents: 310 },
  ];
  const data = {
    offers,
    orders: [],
    purchases: {
      "2026-12-27": { count: 1, total: 800, items: [{ ...original, gross: 600, packs: 1, cost: 800 }] },
    },
    stock: {
      version: 1,
      events: [],
      lots: [{ id: "l", recipe: null, offer: "old", remaining: 34999, value: 250, created: "" }],
    },
  };
  const item = weekly(data, "2026-12-26").items[0];
  expect(item).toMatchObject({
    shortage: 250.01,
    best: { id: "small", packs: 2, total: 620, surplus: 249.99 },
  });
  const row = purchaseOptions(priceIndex(offers), item);
  expect(row).toMatchObject({
    id: "old",
    cost: 800,
    estimate: 950,
    planned: { id: "new", previous: original },
  });
  expect(row.choices).toHaveLength(2);
  data.stock.lots[0].remaining = 60000;
  expect(weekly(data, "2026-12-26").items).toHaveLength(0);
});

it("desempata por menor sobrante y excluye coincidencias parciales", () => {
  const a = {
    id: "a",
    name: "Cacao",
    unit: "g",
    supplier: "A",
    size: 1000,
    cents: 600,
    created_at: "2026-12-01",
  };
  const offers = [a, { ...a, id: "b", size: 500 }, { ...a, name: "Cacao dulce", cents: 1 }];
  expect(bestPack(offers, "Cacao", "g", 500)).toMatchObject({ id: "b", surplus: 0 });
  expect(bestPack(offers, "Cacao", "ml", 500)).toBeUndefined();
});

it("repone la oferta de la receta al último precio de ese proveedor y presentación", () => {
  const offer = {
    id: "original",
    name: "Harina",
    unit: "g",
    size: 500,
    supplier: "Molino",
    cents: 100,
    created_at: "2026-11-01",
  };
  const current = { ...offer, id: "actual", cents: 125, created_at: "2026-12-01" };
  const offers = [
    offer,
    current,
    { ...current, id: "otro", supplier: "Tienda", cents: 80 },
    { ...current, id: "grande", size: 1000 },
  ];
  expect(purchaseForRun(offers, offer, 500.01)).toEqual({ id: "original", packs: 2, cents: 125 });
});

it("descuenta gastos, bajas, cancelaciones y reembolsos definitivos una sola vez", () => {
  expect(monthlyResult({ profit: 1400, losses: 0, cancelledCost: 0 }, 100)).toBe(1300);
  expect(monthlyResult({ profit: 50, losses: 25, cancelledCost: 30, commercial: 10 }, 20)).toBe(-35);
});
