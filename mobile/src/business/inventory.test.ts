import { expect, it } from "vitest";
import {
  describeLot, lotIndex, type Lot,
  consumptionBalances,
  preparationUses,
  stockGroups,
  purchaseBalance,
  stockValue,
  netPurchases,
  rawAmount,
  missingSupplies,
  purchaseTotals,
  lastPurchases,
  purchaseFields,
  type Run,
} from "./inventory";
it("respeta las centésimas y exige unidades enteras", () => {
  expect(rawAmount("12,35", "g", "Harina")).toBe(1235);
  expect(rawAmount("2", "u", "Huevos")).toBe(200);
  expect(() => rawAmount("1,5", "u", "Huevos")).toThrow();
});
it("arrastra los paquetes previstos por fecha sin mezclar ofertas ni descontar preparados", () => {
  const item = {
    id: "a",
    size: 500,
    unit: "g",
    gross: 300,
    name: "Harina",
    supplier: "Sierra",
    packs: 1,
    cost: 360,
  };
  const day = { items: [item], count: 1, total: 360 };
  const lot = { id: "1", offer: "a", recipe: null, remaining: 10000, value: 80, created: "" };
  const result = netPurchases({
    purchases: { "2026-12-27": day, "2026-12-26": day, "2026-12-28": day },
    stock: {
      version: 3,
      events: [],
      lots: [
        lot,
        { ...lot, id: "2", offer: "b", remaining: 100000 },
        { ...lot, id: "3", offer: null, recipe: "masa" },
      ],
    },
  });
  expect(Object.values(result).map((d) => d.total)).toEqual([360, 0, 360]);
  expect(day.items[0].packs).toBe(1);
});

it("suma el valor de cada lote en centavos aunque se repita el proveedor", () => {
  expect(
    stockValue([
      { offer: "a", value: 382 },
      { offer: "a", value: 360 },
      { offer: null, value: 70 },
    ]),
  ).toEqual({ supplies: 742, prepared: 70, count: 2, total: 812 });
});

it("distingue un lote sin costo de un inventario vacío", () => {
  expect(stockValue([])).toEqual({ supplies: 0, prepared: 0, count: 0, total: 0 });
  expect(stockValue([{ offer: "a", value: 0 }]).count).toBe(1);
});

it("conserva el importe del recibo al cambiar paquetes y calcula el total solo si está vacío", () => {
  expect(purchaseTotals("2", "3,75", 1000, 200)).toEqual({ packs: 2, cents: 375, amount: 2000 });
  expect(purchaseTotals("3", "", 1000, 200)).toEqual({ packs: 3, cents: 600, amount: 3000 });
  expect(() => purchaseTotals("1,5", "", 1000, 200)).toThrow();
  expect(() => purchaseTotals("0", "10", 1000, 200)).toThrow();
  expect(() => purchaseTotals("1", "0", 1000, 200)).toThrow();
});

it("suma el faltante de varias etapas, respeta las correcciones y excluye vencidos y otros proveedores", () => {
  const lot = { id: "1", offer: "a", recipe: null, remaining: 10000, value: 80, created: "" };
  const stock = {
    version: 3,
    events: [],
    lots: [lot, { ...lot, id: "2", expiry: "2026-12-25" }, { ...lot, id: "3", offer: "b" }],
  };
  const run: Run = {
    estimated: 0,
    packaging: 0,
    steps: ["masa", "crema"].map((recipe) => ({
      recipe,
      name: recipe,
      revision: 1,
      required: 1,
      fresh: 1,
      batches: 1,
      produced: 1,
      active: 1,
      extras: 0,
      supplies: [{ offer: "a", name: "Harina", supplier: "Molino", unit: "g", amount: 12000, missing: 0 }],
    })),
  };
  const today = "2026-12-26";
  expect(preparationUses(run, { masaa: "10,25" })).toEqual([
    { recipe: "masa", offer: "a", amount: 1025 },
    { recipe: "crema", offer: "a", amount: 12000 },
  ]);
  expect(() => preparationUses(run, { masaa: "" })).toThrow("Harina");
  expect(() => consumptionBalances(run, stock, today, { masaa: "" })).toThrow("Harina");
  expect(missingSupplies(run, stock, today, {})).toEqual([{ id: "a", shortage: 140 }]);
  expect(missingSupplies(run, stock, today, { masaa: "10,25" })).toEqual([{ id: "a", shortage: 30.25 }]);
  expect(missingSupplies(run, stock, today, { masaa: "50", cremaa: "50" })).toEqual([]);
  expect(consumptionBalances(run, stock, today, { masaa: "10,25", cremaa: "50" })).toEqual([
    { id: "a", before: 100, used: 60.25, after: 39.75, shortage: 0 },
  ]);
  const versions = { a: "b" };
  run.steps[1].supplies[0].offer = "b";
  expect(consumptionBalances(run, { ...stock, versions }, today, {})).toEqual([
    { id: "b", before: 200, used: 240, after: 0, shortage: 40 },
  ]);
  expect(purchaseBalance(stock.lots, today, "a", 50, versions)).toEqual({ before: 200, after: 250 });
  expect(stockGroups(stock.lots, today, versions)).toMatchObject([{ quantity: 200, expired: 1 }]);
  expect(lot.remaining).toBe(10000);
});

it("muestra el saldo por oferta, sin mezclar precios, vencidos ni recetas", () => {
  const flour = { id: "l1", offer: "a", recipe: null, remaining: 12525, value: 25, created: "" };
  const lots = [
    flour,
    { ...flour, id: "l2", purchasedOffer: "b", remaining: 50000, expiry: "2026-12-26" },
    { ...flour, id: "l3", expiry: "2026-12-25" },
    { ...flour, id: "l4", offer: "b" },
    { ...flour, id: "l5", offer: null, recipe: "pan", remaining: 3 },
  ];
  const rows = stockGroups(lots, "2026-12-26");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatchObject({ quantity: 625.25, value: 50, expired: 1 });
  expect(rows[0].lots).toHaveLength(3);
  expect(rows[2].quantity).toBe(3);
  expect(purchaseBalance(lots, "2026-12-26", "a", 2000)).toEqual({ before: 625.25, after: 2625.25 });
  expect(purchaseBalance([], "2026-12-26", "a", 1000)).toEqual({ before: 0, after: 1000 });
});

it("recupera cantidad y total de la misma presentación aunque cambie su precio", () => {
  const source = { offer: "old", unit: "g", size: 1000, day: "2026-12-24", packs: 3, cents: 1599 };
  const offers = [{ id: "current", size: 1000, unit: "g", cents: 550 } as import("./model").Offer];
  const stock = {
    versions: { old: "current" },
    recentPurchases: [
      { ...source, offer: "otro", day: "2026-12-25" },
      { ...source, size: 500, day: "2026-12-25" },
      { ...source, unit: "ml", day: "2026-12-25" },
      { ...source, packs: 0, day: "2026-12-25" },
      { ...source, day: "2026-12-22" },
      source,
    ],
  };
  const recent = lastPurchases(stock, offers);
  expect([...recent.keys()]).toEqual(["current"]);
  expect(recent.get("current")).toEqual(source);
  expect(lastPurchases({}, offers).size).toBe(0);
});

it("al repetir una compra solo rellena cantidad y total", () => {
  const paid = {
    offer: "a", unit: "g", size: 500, day: "2026-12-20", packs: 2, cents: 405,
    payment: "partial", paid: 150, expiry: "2026-12-30", due: "2027-01-01",
  };
  expect(purchaseFields(paid)).toEqual({ quantity: "2", price: "4.05" });
});

it("mantiene el proveedor original, la sustitución y la versión de la receta en el índice", () => {
  const data = {
    offers: [{ id: "a", name: "Harina", unit: "g", supplier: "Original" }, { id: "b", supplier: "Nuevo" }],
    recipes: [{ id: "r", name: "Crema", revision: 2 }],
  } as unknown as import("./model").Workshop;
  const lots: Lot[] = [
    { id: "1", created: "2026-12-10", value: 20, recipe: null, offer: "a", purchasedOffer: "b", remaining: 150 },
    { id: "2", created: "2026-12-11", value: 60, offer: null, recipe: "r", remaining: 3 },
  ];
  const index = lotIndex(data);
  expect(lots.map(index.detail)).toEqual(lots.map(lot => describeLot(data, lot)));
  expect(index.label({ lots })).toBe("Harina Nuevo · Sustituye a Original Crema Receta v2");
});
