import { expect, it } from "vitest";
import { preparationCosts, quoteCosts } from "./quoteCosts";
import type { Quote, Recipe } from "./model";

const recipe = (name: string, active: number, extras: number, cents: number): Recipe => ({
  name,
  id: name,
  family: name,
  revision: 1,
  steps: "",
  active,
  extras,
  hourly: 450,
  portions: 12,
  waiting: 0,
  components: [],
  ingredients: cents
    ? [{ id: "mix", supplier: "Taller", name: "Mezcla", quantity: 1, size: 100, cents, unit: "g" }]
    : [],
});
const whole = {
  recipe: {
    ...recipe("Torta", 20, 0, 0),
    components: [{ recipe: "Crema", quantity: 9, uses: [{ role: "finish", quantity: 9 }] }],
  },
  preparations: [
    { recipe: recipe("Bizcocho", 20, 45, 37345), batches: 1, spare: 0 },
    { recipe: recipe("Crema", 15, 10, 45300), batches: 1, spare: 3 },
  ],
  quantity: 1,
  batches: 1,
  spare: 0,
  goal: 30,
  sale: 2800,
  cost: 1414,
  suggested: 2020,
  product: { packaging: 120, portions: 12 },
  roundedUsage: true,
} as Quote;

it("reconcilia las preparaciones por separado, sin cobrar dos veces la crema", () => {
  const lines = preparationCosts(whole);
  expect(lines.map((p) => [p.name, p.total])).toEqual([
    ["Bizcocho", 568],
    ["Crema", 576],
    ["Montaje y decoración", 150],
  ]);
  for (const line of lines)
    expect(line.materials.reduce((s, m) => s + m.cents, line.labor + line.services)).toBe(line.total);
  expect(quoteCosts(whole)).toMatchObject({ partial: false, production: 1294, cost: 1414, profit: 1386 });
});
it("una porción asume su parte de la tanda pero todo su empaque y su adicional", () => {
  const q = {
    ...whole,
    product: { ...whole.product, packaging: 20, portions: 1 },
    extra: { name: "Dulce", cost: 25, charge: 100 },
    cost: 1339,
    sale: 375,
    spare: 11,
  };
  expect(quoteCosts(q)).toMatchObject({
    partial: true,
    produced: 12,
    sold: 1,
    share: 108,
    cost: 153,
    profit: 222,
    suggested: 219,
  });
  expect(q.cost).toBe(1339);
});
it("reparte dos tandas por porciones y cobra empaque por caja", () => {
  const q = {
    ...whole,
    batches: 2,
    quantity: 3,
    product: { ...whole.product, portions: 5, packaging: 30 },
    spare: 9,
    cost: 2090,
  };
  expect(quoteCosts(q)).toMatchObject({ produced: 24, sold: 15, share: 1250, cost: 1340 });
});
it("calcula la merma después de agrupar tandas y mantiene el total histórico", () => {
  const base = recipe("Pan", 0, 0, 300);
  const q = {
    ...whole,
    product: { ...whole.product, packaging: 0 },
    recipe: { ...base, ingredients: [{ ...base.ingredients[0], unit: "u", waste: 10, size: 3 }] },
    preparations: [],
    batches: 2,
    cost: 300,
  };
  expect(preparationCosts(q)[0].materials[0]).toMatchObject({ quantity: 3, cents: 300 });
  expect(preparationCosts({ ...q, cost: 888 })).toEqual([]);
});
