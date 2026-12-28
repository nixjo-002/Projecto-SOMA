import { expect, it } from "vitest";
import {
  directBalance,
  manualRecipeCost,
  saleCostDraft,
  saleLineDraft,
  resaleOptions,
  capacity,
  putLine,
  cartItems,
  counterTotal,
  counterChoices,
  counterInput,
} from "./counterSale";
import type { Product, Recipe } from "./model";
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

it("mantiene separadas las compras de otras referencias y las porciones de recetas", () => {
  const p = { ...box, recipe: null, portions: 1, stockOffer: "blue" };
  const [blue, other, red, bread] = counterChoices(
    [
      p,
      { ...p, id: "other", family: "b" },
      { ...p, id: "red", family: "red", stockOffer: "red" },
      { ...box, id: "bread", family: "bread", recipe: "blue" },
    ],
    [
      { offer: "blue", remaining: 2000 },
      { offer: "blue", remaining: 300, expiry: "2026-12-25" },
      { offer: "red", remaining: 100 },
      { recipe: "blue", remaining: 4 },
    ],
    today,
  );
  expect(blue.units).toBe(20);
  const cart = [{ choice: blue, quantity: 3, price: 800 }];
  expect(capacity(other, cart)).toBe(17);
  expect(capacity(red, cart)).toBe(1);
  expect(capacity(bread, cart)).toBe(2);
  expect(counterInput(blue, "3", "8", "", "cash", 2)).toMatchObject({
    source: "stock",
    quantity: 3,
    price: 800,
  });
  expect(cartItems(cart)).toEqual([{ product: "p", quantity: 3, price: 800, source: "stock" }]);
  expect(() => putLine(cart, { choice: other, quantity: 18, price: 800 })).toThrow("cantidad");
});
it("un producto vinculado agotado nunca pasa a costo manual", () => {
  const p = { ...box, recipe: null, portions: 1, stockOffer: "blue" };
  const [choice] = counterChoices([p], [{ offer: "blue", remaining: 99 }], today);
  expect(capacity(choice, [])).toBe(0);
  expect(() => counterInput(choice, "1", "8", "5", "cash", 2)).toThrow("No quedan unidades");
  expect(() => putLine([], { choice, quantity: 1, price: 800, unitCost: 500 })).toThrow("cantidad");
});

it("solo propone referencias en unidades e identifica cada compra por separado", () => {
  const base = {
    name: "Camiseta",
    supplier: "Textiles",
    size: 10,
    cents: 5000,
    unit: "u",
    created_at: "2026-12-01",
  };
  const options = resaleOptions(
    [
      { ...base, id: "a" },
      { ...base, id: "b" },
      { ...base, id: "c", unit: "g" },
    ],
    [
      { offer: "a", remaining: 200 },
      { offer: "b", remaining: 2000 },
      { offer: "c", remaining: 1000 },
    ],
    today,
  );
  expect(options.map((o) => [o.key, o.available])).toEqual([
    ["b", 20],
    ["a", 2],
  ]);
});

it("sugiere el costo de la receta por presentación y excluye el empaque una vez", () => {
  const data = {
    recipes: [{ id: "r", portions: 12 } as Recipe],
    priceReview: [{ id: "p", quantity: 1, cost: 1414, original: 1414 }],
  };
  expect(manualRecipeCost(data, { ...box, portions: 12, packaging: 120 })).toBe(1294);
  expect(manualRecipeCost(data, { ...box, recipe: null, packaging: 120 })).toBeUndefined();
  data.priceReview[0] = { id: "p", quantity: 12, cost: 1534, original: 1534 };
  expect(manualRecipeCost(data, { ...box, portions: 1, packaging: 20 })).toBe(108);
});

it("abre la venta con el costo de la receta y conserva ajustes del carrito sin cambiar el catálogo", () => {
  const [choice] = counterChoices([{ ...box, portions: 12, packaging: 120, price: 2800 }], [], today);
  const draft = saleCostDraft(1294);
  expect(draft).toEqual({ fromRecipe: true, value: "12.94" });
  expect(directBalance("1", "28", draft.value, 120)).toMatchObject({ totalCost: 1414, profit: 1386 });
  const line = { choice, quantity: 1, price: 2800, unitCost: 1294, fromRecipe: true };
  expect(saleCostDraft(1294, line)).toEqual(draft);
  expect(saleCostDraft(1294, { ...line, unitCost: 1300, fromRecipe: false })).toEqual({
    value: "13.00",
    fromRecipe: false,
  });
  expect(cartItems([line])[0]).not.toHaveProperty("fromRecipe");
  expect(saleCostDraft(undefined)).toEqual({ value: "", fromRecipe: false });
});

it("conserva seis galletas al volver, sin arrastrar el costo manual a la producción", () => {
  const product = { ...box, price: 135, portions: 1 };
  const drafts = new Map([[product.id, { count: "6", price: "1.35", cost: "0.35", fromRecipe: false }]]);
  const [direct] = counterChoices([product], [], today);
  const line = saleLineDraft(direct, drafts, 40);
  expect(counterTotal(line.count, line.price)).toBe(810);
  expect(line.cost).toBe("0.35");
  expect(saleLineDraft({ ...direct, product: { ...product, id: "another" } }, drafts, 40))
    .toMatchObject({ count: "1", cost: "0.40" });
  const [ready] = counterChoices([product], [{ recipe: "r", remaining: 24 }], today);
  const next = saleLineDraft(ready, drafts);
  expect(next).toMatchObject({ count: "6", price: "1.35", cost: "" });
  expect(counterInput(ready, next.count, next.price, next.cost, "cash", 2))
    .toMatchObject({ source: "stock", quantity: 6, price: 135 });
});

it("seis unidades y una caja de seis comparten costo de preparación y separan el empaque", () => {
  const single = { ...box, portions: 1, packaging: 15 };
  const pack = { ...box, id: "pack", portions: 6, packaging: 65 };
  const data = {
    recipes: [{ id: "r", portions: 24 } as Recipe],
    priceReview: [
      { id: "p", quantity: 24, cost: 1188, original: 1188 },
      { id: "pack", quantity: 4, cost: 1088, original: 1088 },
    ],
  };
  const [choice] = counterChoices([single], [], today);
  const line = { choice, quantity: 6, price: 135, unitCost: 35, fromRecipe: true };
  expect(manualRecipeCost(data, single)).toBe(35);
  const total = manualRecipeCost(data, single, 6);
  expect(total).toBe(207);
  expect(manualRecipeCost(data, pack)).toBe(207);
  expect(manualRecipeCost(data, single, 1.5)).toBeUndefined();
  expect(directBalance("6", "1.35", "0.35", 15, total)).toEqual({ sale: 810, totalCost: 297, profit: 513 });
  expect(directBalance("1", "8.10", "2.07", 65, total)?.totalCost).toBe(272);
  expect(cartItems([line], data)[0]).toMatchObject({ recipeTotal: 207 });
  expect(cartItems([{ ...line, quantity: 7 }], data)[0]).toMatchObject({ recipeTotal: 242 });
  expect(cartItems([{ ...line, fromRecipe: false }], data)[0]).not.toHaveProperty("recipeTotal");
  expect(directBalance("6", "1.35", "0.35", 15)?.totalCost).toBe(300);
});
