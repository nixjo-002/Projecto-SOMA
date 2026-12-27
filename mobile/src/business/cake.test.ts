import { expect, it } from "vitest";
import { cakeDetails, isCake, orderNotes, orderInstructions, finishingDetails } from "./cake";
import { draftFor, ingredients, recipeBody, type Part } from "./recipeDraft";
import type { Quote, Recipe } from "./model";

const filling: Part = { recipe: "cream", role: "filling", quantity: 6 };
const finish: Part = { recipe: "cream", role: "finish", quantity: 3 };
const base: Part = { recipe: "sponge", role: "base", quantity: 1 };
const cake: Recipe = {
  id: "cake",
  family: "family",
  revision: 1,
  name: "Vainilla",
  portions: 12,
  active: 20,
  waiting: 0,
  hourly: 450,
  extras: 0,
  steps: "",
  components: ingredients([base, filling, finish]).components,
  ingredients: [],
};

it("reabre el relleno y la cobertura por separado y vuelve a sumar sus cantidades", () => {
  expect(isCake(cake)).toBe(true);
  const draft = draftFor(cake);
  expect(draft.lines).toEqual([base, filling, finish]);
  draft.lines[2].quantity = 7;
  expect(recipeBody(draft).components[1]).toEqual({
    recipe: "cream",
    quantity: 13,
    uses: [
      { role: "filling", quantity: 6 },
      { role: "finish", quantity: 7 },
    ],
  });
  expect(cake.components[1].quantity).toBe(9);
  draft.lines.splice(1, 1);
  expect(recipeBody(draft).components[1].quantity).toBe(7);
});
it("distingue dos usos de una preparación y evita sumar una línea repetida", () => {
  expect(() => ingredients([filling, filling])).toThrow(/incluida/);
  expect(() => ingredients([filling, { recipe: "cream", quantity: 3 }])).toThrow(/incluida/);
  expect(() => ingredients([filling, { ...finish, quantity: 10000 }])).toThrow(/10 000/);
  expect(
    ingredients([base, filling, finish, { recipe: "berries", role: "extra", quantity: 1 }]).components,
  ).toHaveLength(3);
  expect(isCake({ components: [{ recipe: "cream", quantity: 2 }] } as Recipe)).toBe(false);
});
it("muestra los sabores de la cotización original aunque cambie el catálogo", () => {
  const q = {
    recipe: cake,
    preparations: [
      { recipe: { id: "sponge", name: "Bizcocho de vainilla" } },
      { recipe: { id: "cream", name: "Ganache" } },
    ],
  } as Quote;
  expect(cakeDetails(q)).toEqual([
    "Bizcocho y sabor · Bizcocho de vainilla · 1 porción",
    "Relleno · Ganache · 6 porciones",
    "Cobertura y decoración · Ganache · 3 porciones",
  ]);
  expect(cakeDetails()).toEqual([]);
});
it("mantiene la dedicatoria y la decoración en las indicaciones de cada pedido", () => {
  expect(orderNotes(" Retiro en tienda ", "Lila", "Para Ana")).toBe(
    "Decoración · Lila\nMensaje en la torta · Para Ana\nRetiro en tienda",
  );
  expect(orderNotes("Otra entrega", "", " ")).toBe("Otra entrega");
});

it("separa la personalización sin perder acentos, signos ni indicaciones de entrega", () => {
  const notes = orderNotes("Av. Quito · local 3\nEntregar a José", "Rosas lilas", "¡Feliz día, Ma · 60!");
  const q = { quantity: 2, extra: { name: "Vela", cost: 40, charge: 90 } } as Quote;
  expect(finishingDetails(notes, q)).toEqual([
    { label: "Decoración", value: "Rosas lilas" },
    { label: "Mensaje en la torta", value: "¡Feliz día, Ma · 60!" },
    { label: "Indicaciones", value: "Av. Quito · local 3\nEntregar a José" },
    { label: "Adicional", value: "2 × Vela" },
  ]);
});
it("admite solo dedicatoria y conserva las notas libres de pedidos anteriores", () => {
  expect(orderInstructions(orderNotes("", "", "Ana"))).toEqual([
    { label: "Mensaje en la torta", value: "Ana" },
  ]);
  const legacy = "Llamar antes\nDecoración · consultar";
  expect(orderInstructions(legacy)).toEqual([{ label: "Indicaciones", value: legacy }]);
  expect(finishingDetails("")).toEqual([]);
});
