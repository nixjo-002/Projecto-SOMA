import { expect, it } from "vitest";
import { batchChanges, initialScale, scaleCake } from "./cakeScale";
import { ingredients, type Line } from "./recipeDraft";

const lines: Line[] = [
  { recipe: "sponge", role: "base", quantity: 1 },
  { recipe: "cream", role: "filling", quantity: 6 },
  { recipe: "cream", role: "finish", quantity: 3 },
  { offer: "sugar", quantity: 125, waste: 5 },
  { offer: "sign", quantity: 1, waste: 0 },
];

it("adapta de 12 a 18 personas, conserva el letrero y suma los dos usos de crema", () => {
  const result = scaleCake(lines, initialScale(12), 18, new Set([lines[4]]));
  expect(result.error).toBe("");
  expect(result.lines.map((l) => l.quantity)).toEqual([2, 9, 5, 188, 1]);
  expect(result.rows.map((r) => r.rounded)).toEqual([true, false, true, true, false]);
  expect(ingredients(result.lines).components[1]).toEqual({
    recipe: "cream",
    quantity: 14,
    uses: [
      { role: "filling", quantity: 9 },
      { role: "finish", quantity: 5 },
    ],
  });
  expect(result.lines[3]).toMatchObject({ waste: 5 });
  expect(lines.map((l) => l.quantity)).toEqual([1, 6, 3, 125, 1]);
});

it("vuelve al tamaño original sin acumular redondeos, incluso tras una edición", () => {
  const medium = scaleCake(lines, initialScale(12), 18, new Set([lines[4]]));
  const large = scaleCake(medium.lines, medium.scale, 24, new Set());
  expect(large.lines.map((l) => l.quantity)).toEqual([2, 12, 6, 250, 1]);
  expect(scaleCake(large.lines, large.scale, 12, new Set()).lines).toEqual(lines);
  const edited = [...medium.lines];
  edited[1] = { ...edited[1], quantity: 12 };
  const adjusted = scaleCake(edited, medium.scale, 24, new Set([edited[4]]));
  expect(adjusted.lines.map((l) => l.quantity)).toEqual([2, 16, 6, 250, 2]);
});

it("avisa antes de superar los límites del ingrediente o la suma de un relleno compartido", () => {
  const base = initialScale(1);
  expect(scaleCake(lines, base, 1200, new Set()).error).toMatch(/10 000/);
  expect(scaleCake([{ offer: "a", quantity: 10000000, waste: 0 }], base, 2, new Set()).error).toMatch(
    /insumo/,
  );
  for (const n of [0, 1.5, 10001]) expect(() => scaleCake(lines, base, n, new Set())).toThrow();
});

it("avisa una sola vez al pasar de una a dos tandas de crema compartida", () => {
  const recipes = [{ id: "cream", name: "Crema", portions: 12 }];
  const result = scaleCake(lines, initialScale(12), 18, new Set());
  expect(batchChanges(lines, result.lines, recipes)).toEqual([
    { id: "cream", name: "Crema", from: 1, to: 2, required: 14, spare: 10 },
  ]);
  const fixed = scaleCake(lines, initialScale(12), 18, new Set([lines[2]]));
  expect(batchChanges(lines, fixed.lines, recipes)).toEqual([]);
  expect(batchChanges(result.lines, lines, recipes)).toMatchObject([{ from: 2, to: 1, spare: 3 }]);
});
