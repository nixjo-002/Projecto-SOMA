import { expect, it } from "vitest";
import { iconFor } from "./itemMatching";
import { priceComparison, unitPrice } from "./model";

it.each([
  ["Brownies de chocolate", "brownie"],
  ["Chocolate 70%", "chocolate"],
  ["Caja de seis brownies", "box"],
  ["Torta de fresas", "cake"],
  ["Tres leches", "cake"],
  ["Pan de queso", "bread"],
  ["Queso para pan", "cheese"],
  ["Azúcar impalpable", "sugar"],
  ["Harina de TRIGO", "flour"],
  ["Frutillas", "berry"],
  ["Café molido", "coffee"],
  ["Leche de coco", "milk"],
  ["Croissants", "croissant"],
  ["Limones", "lemon"],
  ["Helado de vainilla", "icecream"],
  ["Dona de chocolate", "donut"],
])("elige el icono de %s", (name, key) => expect(iconFor(name, "product")).toBe(key));
it("no infiere un artículo por fragmentos del nombre", () => {
  for (const name of ["", "Pantalla", "Panadería", "Merchandising", "SKU123"]) {
    expect(iconFor(name, "supply")).toBe("supply");
    expect(iconFor(name, "product")).toBe("product");
  }
});
it.each([
  ["g", 500, 450, "$9.00 por kg"],
  ["ml", 250, 120, "$4.80 por L"],
  ["u", 12, 300, "$0.25 por unidad"],
] as const)("normaliza la presentación en %s", (unit, size, cents, expected) =>
  expect(unitPrice({ unit, size, cents })).toBe(expected),
);

it("no duplica el mínimo al cotizar sin margen objetivo", () => {
  const { bars, netPerUnit } = priceComparison({
    quantity: 2,
    price: 900,
    cost: 1240,
    suggested: 620,
    goal: 0,
  });
  expect(bars.map((b) => b.value)).toEqual([620, 900]);
  expect(netPerUnit).toBe(280);
});
it("redondea el precio mínimo hacia arriba sin distorsionar el resultado medio", () => {
  const { bars, netPerUnit } = priceComparison({
    quantity: 3,
    price: 100,
    cost: 301,
    suggested: 144,
    goal: 30,
  });
  expect(bars.map((b) => b.value)).toEqual([101, 100, 144]);
  expect(bars[2].width).toBe(100);
  expect(netPerUnit).toBeCloseTo(-1 / 3);
});
