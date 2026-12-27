import { expect, it } from "vitest";
import {
  directBalance,
  capacity,
  putLine,
  cartItems,
  counterTotal,
  counterChoices,
  counterInput,
} from "./counterSale";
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
it("comparte existencias entre cajas y unidades y las devuelve al quitar la caja", () => {
  const [a, b] = counterChoices(
    [box, { ...box, id: "s", family: "s", portions: 1 }],
    [{ recipe: "r", remaining: 3 }],
    today,
  );
  const pair = a.product.id === "p" ? a : b;
  const single = pair === a ? b : a;
  const line = { choice: pair, quantity: 1, price: 300 };
  const bread = { choice: single, quantity: 1, price: 200 };
  const cart = putLine(putLine([], line), bread);
  expect(capacity(single, cart)).toBe(1);
  expect(() => putLine(cart, { ...bread, quantity: 2 })).toThrow("cantidad");
  expect(cartItems(putLine(cart, { ...line, price: 290 }))).toEqual([
    { product: "p", quantity: 1, price: 290, source: "stock" },
    { product: "s", quantity: 1, price: 200, source: "stock" },
  ]);
  expect(capacity(single, putLine(cart, { ...line, quantity: 0 }))).toBe(3);
});
it("mantiene costos externos y limita productos distintos sin impedir correcciones", () => {
  const [choice] = counterChoices([box], [], today);
  const line = { choice, quantity: 2, price: 300, unitCost: 120 };
  expect(cartItems([line])[0]).toMatchObject({ source: "external", unitCost: 120 });
  const cart = Array.from({ length: 30 }, (_, i) => ({
    ...line,
    choice: { ...choice, product: { ...box, id: String(i) } },
  }));
  expect(() => putLine(cart, line)).toThrow("30");
  expect(putLine(cart, cart[0])).toHaveLength(30);
});

it("resta el costo y el empaque por cada unidad vendida y muestra pérdidas", () => {
  expect(directBalance("3", "8,50", "5.25", 15)).toEqual({ sale: 2550, totalCost: 1620, profit: 930 });
  expect(directBalance("2", "4", "4", 25)?.profit).toBe(-50);
  expect(directBalance("1", "4.25", "4", 25)?.profit).toBe(0);
  expect(directBalance("2", "5", "", 0)).toBeNull();
  expect(directBalance("1", "1", "0", 0)).toBeNull();
  expect(directBalance("0", "5", "2", 0)).toBeNull();
});
