import { expect, it } from "vitest";
import { overview, sections, searchRows } from "./navigation";
import type { Workshop, Product } from "./model";
import type { Order } from "./orders";

const empty = { offers: [], recipes: [], products: [], quotes: [], orders: [] };
it("guía el primer pedido sin saltar el vínculo de la receta", () => {
  expect(overview(empty).setup?.step).toBe(1);
  const inputs = { ...empty, offers: [{}] as Workshop["offers"] };
  expect(overview(inputs).setup?.step).toBe(2);
  const recipes = { ...inputs, recipes: [{}] as Workshop["recipes"] };
  expect(overview(recipes).setup?.step).toBe(3);
  const p = { id: "1", recipe: "r", family: "p", revision: 1 } as Product;
  expect(
    overview({ ...recipes, products: [p, { ...p, id: "2", revision: 2, recipe: null }] }).setup?.step,
  ).toBe(3);
  const products = { ...recipes, products: [p] };
  expect(overview(products).setup?.step).toBe(4);
  expect(overview({ ...products, quotes: [{}] as Workshop["quotes"] }).setup?.step).toBe(5);
});
it("cuenta una sola entrega por carrito y conserva saldos de entregados y anticipos", () => {
  const o = { cart: "g", status: "confirmed", sale: 200, entries: [{ cents: 50 }] } as Order;
  const result = overview({
    ...empty,
    orders: [
      { ...o, status: "cancelled" },
      o,
      { ...o, sale: 700 },
      { ...o, cart: null, status: "delivered" },
    ],
  });
  expect(result).toMatchObject({ count: 1, due: 950, setup: null });
  expect(result.next).toBe(o);
});
it("solo ofrece áreas activas para el negocio", () => {
  const keys = sections({}).flatMap((g) => g.items.map((i) => i[0]));
  expect(keys).toHaveLength(8);
  expect(keys).not.toContain("cash");
  expect(keys).not.toContain("catalog");
  expect(sections({ localCatalog: true }).flatMap((g) => g.items.map((i) => i[0]))).toContain("catalog");
});
it("busca por palabras sin importar el orden, las tildes o la página", () => {
  const all = Array.from({ length: 1000 }, (_, i) => "Proveedor " + i);
  all.push("Azúcar · Cañaveral");
  expect(searchRows(all, "  cana AZUCAR ", (x) => x)).toEqual(["Azúcar · Cañaveral"]);
  expect(searchRows(all, "  ", (x) => x)).toBe(all);
});
