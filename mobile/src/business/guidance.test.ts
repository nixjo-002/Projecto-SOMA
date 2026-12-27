import { expect, it } from "vitest";
import {
  orderEntry,
  saleUnit,
  recipeShelf,
  presentationName,
  afterSave,
  formats,
  orderSize,
  packSizes,
  quotable,
} from "./guidance";
import type { Product, Recipe } from "./model";

const p = { id: "p", family: "p", recipe: "r", revision: 1 } as Product;
const data = { recipes: [{ id: "r" } as Recipe], products: [p] };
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
