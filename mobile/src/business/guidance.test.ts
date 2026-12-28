import { expect, it } from "vitest";
import {
  orderEntry,
  firstProductStep,
  quoteEntry,
  quoteTotals,
  quoteChoices,
  saleUnit,
  recipeShelf,
  presentationName,
  afterSave,
  formats,
  preparationFormats,
  presentationDrafts,
  orderSize,
  packSizes,
  quotable,
} from "./guidance";
import type { Product, Recipe } from "./model";

const p = { id: "p", family: "p", recipe: "r", revision: 1 } as Product;
const data = { recipes: [{ id: "r" } as Recipe], products: [p] };
it("permite buscar cotizaciones anteriores aunque las 50 recientes estén usadas", () => {
  const quotes = Array.from({ length: 50 }, (_, i) => ({
    id: String(i),
    created_at: "",
    snapshot: {} as import("./model").Quote,
  }));
  const orders = quotes.map(({ id }) => ({ quote: id }) as import("./orders").Order);
  const recent = { products: [], recipes: [], quotes, orders };
  expect(orderEntry({ ...recent, moreQuotes: true }).kind).toBe("order");
  expect(orderEntry({ ...recent, moreQuotes: false }).kind).toBe("recipe");
  expect(orderEntry({ ...recent, quotes: [...quotes, { ...quotes[0], id: "anterior" }] }).kind).toBe("order");
});
it("continúa con el registro exacto recién creado", () => {
  expect(afterSave({ kind: "product", id: "r" }, data)).toEqual({ kind: "product", recipe: "r" });
  expect(afterSave({ kind: "quote", id: "p" }, data)).toEqual({ kind: "quote", product: p });
  expect(afterSave({ kind: "quote", id: "missing" }, data)).toBeNull();
  expect(quotable([p, { ...p, revision: 2, recipe: null }])).toEqual([]);
});
it("propone presentaciones completas sin repetir tamaños", () => {
  expect(formats(12).map((x) => x.key)).toEqual(["1", "4", "6", "12"]);
  expect(formats(1)).toHaveLength(1);
  expect(packSizes("ml").at(-1)).toEqual(["1000", "1 litro"]);
  expect(packSizes("u")[1][0]).toBe("12");
});
it("explica cuándo hacen falta dos tandas y cuánto sobra", () => {
  expect(orderSize("3", 4, 12)).toEqual({ needed: 12, batches: 1, spare: 0 });
  expect(orderSize("4", 4, 12)).toEqual({ needed: 16, batches: 2, spare: 8 });
  for (const v of ["", "0", "1.5", "10001"]) expect(orderSize(v, 4, 12)).toBeNull();
});
it("solo ofrece presentaciones vigentes de la versión exacta", () => {
  const r = { id: "r", family: "f", revision: 1, name: "Brownies", portions: 12 } as Recipe;
  const current = { ...r, id: "r2", revision: 2 };
  const linked = { ...p, id: "p2", revision: 2, recipe: "r2" };
  expect(recipeShelf([r, current], [p, linked, { ...p, family: "old" }])).toEqual([
    { recipe: current, products: [linked] },
  ]);
  expect(presentationName(current, "1")).toBe("Brownies · individual");
  expect(presentationName(current, "4")).toBe("Brownies · caja de 4");
  expect(presentationName({ ...r, name: "b".repeat(90) }, "12")).toHaveLength(90);
});
it("distingue cajas, unidades y tamaños personalizados sin cambiar las cantidades", () => {
  const r = { name: "Brownies", portions: 12 } as Recipe;
  expect(saleUnit({ name: presentationName(r, "4"), portions: 4 }).many).toBe("cajas");
  expect(saleUnit({ name: presentationName(r, "1"), portions: 1 }).one).toBe("unidad");
  expect(saleUnit({ name: presentationName(r, "5"), portions: 5 }).one).toBe("producto");
  expect(presentationName(r, "12")).toBe("Brownies · 12 porciones");
});
it("guía al primer pedido sin exigir una cotización previa ni contar productos sin receta", () => {
  const shop = { ...data, orders: [], quotes: [] };
  expect(orderEntry(shop).kind).toBe("order");
  expect(orderEntry({ ...shop, products: [], recipes: [] }).kind).toBe("recipe");
  expect(orderEntry({ ...shop, products: [] }).kind).toBe("product");
  expect(orderEntry({ ...shop, products: [{ ...p, recipe: null }] }).kind).toBe("link");
});

it("muestra los productos pendientes de receta sin rescatar versiones antiguas", () => {
  const pending = { ...p, id: "pending", recipe: null, revision: 2 };
  const ready = { ...p, id: "ready", family: "other" };
  expect(quoteChoices([pending, p, ready], true)).toEqual([ready, pending]);
  expect(quoteChoices([pending, p, ready], false)).toEqual([ready]);
  expect(quoteEntry(pending, true)).toEqual({
    kind: "link",
    product: pending,
    quoteAfterLink: true,
    forOrder: true,
  });
  expect(quoteEntry(ready)).toEqual({ kind: "quote", product: ready, forOrder: false });
});
it("cotiza dos cajas de cuatro con una tanda de doce y cobra dos empaques", () => {
  expect(orderSize("2", 4, 12)).toEqual({ needed: 8, batches: 1, spare: 4 });
  expect(quoteTotals("2", "3,75", 25)).toEqual({ count: 2, unit: 375, sale: 750, packaging: 50 });
  expect(quoteTotals("2", "", 25)).toBeNull();
  expect(quoteTotals("1,5", "4", 25)).toBeNull();
  expect(quoteTotals("2", "3.456", 25)).toBeNull();
});

it("compara torta entera, porción y cajas sin multiplicar el costo redondeado", () => {
  const options = preparationFormats(12, 1001);
  expect(options.map(({ key, minimum }) => [key, minimum])).toEqual([
    ["1", 84],
    ["4", 334],
    ["6", 501],
    ["12", 1001],
  ]);
  expect(options.at(-1)?.title).toBe("Preparación completa");
  expect(preparationFormats(1, 0)).toMatchObject([{ key: "1", minimum: 0 }]);
  expect(preparationFormats(7).map((o) => o.minimum)).toEqual([undefined, undefined]);
});

it("mantiene la cantidad correcta al cotizar una torta completa y una caja", () => {
  for (const size of preparationFormats(12, 1800)) {
    const count = Number(size.key);
    const quote = orderSize(String(12 / count), count, 12);
    expect(quote).toEqual({ batches: 1, needed: 12, spare: 0 });
  }
});

it("recupera precio y empaque de cada presentación solo dentro del mismo editor", () => {
  const change = presentationDrafts();
  const slice = { recipe: "cake", portions: "1", price: "1.50", packaging: "0.10" };
  const whole = { recipe: "cake", portions: "12", price: "15", packaging: "1" };
  const other = { ...whole, recipe: "pie" };
  const empty = { price: "", packaging: "0.00" };
  expect(change(slice, whole)).toEqual(empty);
  expect(change(whole, slice)).toEqual({ price: "1.50", packaging: "0.10" });
  expect(change(slice, whole)).toEqual({ price: "15", packaging: "1" });
  expect(change(whole, other)).toEqual(empty);
  expect(presentationDrafts()(slice, whole)).toEqual(empty);
});

it("orienta el primer producto según las recetas y la venta sin receta", () => {
  expect(firstProductStep("preparations", false, 0)).toBe("recipe");
  expect(firstProductStep("preparations", false, 1)).toBe("product");
  expect(firstProductStep("preparations", true, 0)).toBe("choose");
  expect(firstProductStep("preparations", true, 2)).toBe("choose");
  expect(firstProductStep(null, undefined, 0)).toBe("choose");
});
