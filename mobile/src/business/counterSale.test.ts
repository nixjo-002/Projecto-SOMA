import { expect, it } from "vitest";
import { counterTotal, counterChoices, counterInput } from "./counterSale";
import type { Product } from "./model";
const box = { id: "p", family: "p", revision: 2, recipe: "r", portions: 2 } as Product;
const today = "2026-12-26";
it("combina lotes vigentes solo de la misma receta y descarta presentaciones anteriores", () => {
  const [item, ...rest] = counterChoices(
    [{ ...box, id: "old", revision: 1 }, box],
    [
      { recipe: "r", remaining: 2, expiry: today },
      { recipe: "r", remaining: 1 },
      { recipe: "r", remaining: 10, expiry: "2026-12-25" },
      { recipe: "old", remaining: 5 },
      { recipe: null, remaining: 9 },
    ],
    today,
  );
  expect(rest).toHaveLength(0);
  expect(item).toMatchObject({ units: 1, available: 3, product: box });
  expect(counterInput(item, "1", "3,50", "", "cash", 7)).toEqual({
    product: "p",
    quantity: 1,
    price: 350,
    source: "stock",
    method: "cash",
    version: 7,
  });
  expect(() => counterInput(item, "2", "3", "1", "cash", 7)).toThrow("Solo puedes");
});
it("exige costo por producto fuera de inventario", () => {
  const [item] = counterChoices([box], [], today);
  expect(() => counterInput(item, "1", "2", "", "cash", 1)).toThrow("Costo");
  expect(counterInput(item, "3", "2", "1,05", "transfer", 1)).toMatchObject({
    source: "external",
    unitCost: 105,
    quantity: 3,
  });
});

it("actualiza el cobro en centavos solo para valores completos", () => {
  expect(counterTotal("3", "0,10")).toBe(30);
  expect(counterTotal("3", "2,")).toBeNull();
  expect(counterTotal("0", "2")).toBeNull();
});
