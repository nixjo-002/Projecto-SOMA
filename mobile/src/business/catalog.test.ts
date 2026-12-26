import { expect, it } from "vitest";
import { choices, toggleProduct } from "./catalog";
const p = {
  id: "a",
  family: "pan",
  revision: 1,
  name: "Pan",
  recipe: "masa",
  portions: 1,
  price: 100,
  packaging: 0,
  pictured: false,
};
const other = { ...p, id: "b", family: "otra" };
const newer = { ...p, id: "c", revision: 2, price: 150 };
const products = [p, other, newer, { ...p, id: "d", family: "sin", recipe: null }];
it("conserva la revisión visible aunque haya un precio nuevo y omite productos sin receta", () => {
  expect(choices(products, ["a"]).map((x) => x.id)).toEqual(["c", "b", "a"]);
  expect(choices(products, []).map((x) => x.id)).toEqual(["c", "b"]);
});
it("reemplaza una versión en su posición sin duplicar la familia", () => {
  expect(toggleProduct(products, ["a", "b"], newer)).toEqual(["c", "b"]);
  expect(toggleProduct(products, ["a", "b"], p)).toEqual(["b"]);
  expect(toggleProduct(products, ["b"], newer)).toEqual(["b", "c"]);
});
