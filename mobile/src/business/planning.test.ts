import { it, expect } from "vitest";
import { bestPack, breakEven, weekly, review } from "./planning";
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
