// Copia de mobile/src/business/quotePlan.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { presentations, quoteRequest, withPackaging } from "./quotePlan";
import type { Recipe, Product } from "./model";
const plan = { count: 12, unit: 95, list: 105, discount: 10, profit: 200, goal: 30 };
const recipe = { id: "r", ingredients: [{ id: "c" }, { id: "a" }] } as Recipe;
const box: Product = {
  id: "b",
  family: "f",
  revision: 1,
  recipe: "r",
  portions: 6,
  packaging: 20,
  name: "Caja",
  price: 800,
  pictured: false,
};
it("convierte porciones exactas sin reaplicar el descuento ni tocar el catálogo", () => {
  expect(quoteRequest(recipe, box, plan)).toEqual({
    product: "b",
    quantity: 2,
    price: 570,
    goal: 30,
    offers: ["c", "a"],
    simulation: { recipe: "r", list: 105, discount: 10 },
  });
  expect(box.price).toBe(800);
});
it("no sustituye una versión por otra y descarta productos desactualizados", () => {
  expect(presentations([box, { ...box, id: "new", revision: 2, recipe: "r2" }], "r", plan)).toEqual([]);
  expect(() => quoteRequest(recipe, { ...box, recipe: "r2" }, plan)).toThrow();
});
it("no redondea paquetes incompletos ni excede los límites del servidor", () => {
  for (const patch of [{ count: 13 }, { unit: 2000000 }]) {
    expect(presentations([box], "r", { ...plan, ...patch })[0].reason).toBeTruthy();
    expect(() => quoteRequest(recipe, box, { ...plan, ...patch })).toThrow();
  }
});

it("recupera el margen al incluir el empaque manteniendo el descuento", () => {
  const input = { ...plan, count: 13, unit: 223, list: 248, profit: 877 };
  const adjusted = withPackaging(input, 2217, 1);
  expect(adjusted).toMatchObject({ list: 271, unit: 244, discount: 10, goal: 30 });
  expect(input.unit).toBe(223);
  expect(withPackaging(input, 2022, 1)).toBeUndefined();
  expect(withPackaging(input, 100000000000, 1)).toBeUndefined();
});
