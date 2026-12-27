import { expect, it } from "vitest";
import { afterSave, formats, orderSize, packSizes, quotable } from "./guidance";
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
