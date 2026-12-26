import { expect, it } from "vitest";
import { groupRequests, choices, toggleProduct } from "./catalog";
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
it("agrupa solo las líneas del mismo carrito y suma las pendientes en centavos", () => {
  const first = {
    id: "a",
    cart: "web",
    name: "Sol",
    phone: "0990000000",
    product: "pan",
    quantity: 2,
    price: 150,
    quote: null,
    notes: "",
    delivery: "2090-01-01T10:00",
  };
  const second = { ...first, id: "b", quantity: 3, price: 110, product: "cacao" };
  const older = { ...first, id: "c", cart: null };
  expect(groupRequests([first, older, second])).toEqual([
    { id: "web", items: [first, second], total: 630 },
    { id: "c", items: [older], total: 300 },
  ]);
});
