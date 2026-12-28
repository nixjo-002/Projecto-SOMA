import { expect, it } from "vitest";
import {
  draftCost,
  partSizes,
  basics,
  grossAmount,
  draftFor,
  ingredients,
  readLine,
  recipeBody,
  times,
} from "./recipeDraft";
import type { Recipe } from "./model";

it("valida cada paso antes de guardar", () => {
  const draft = draftFor();
  expect(() => basics(draft)).toThrow(/nombre/);
  expect(() => basics({ ...draft, name: "Pan", portions: "0" })).toThrow(/Porciones/);
  expect(() => ingredients([])).toThrow(/Agrega/);
  expect(() => readLine(false, "", "100", "0")).toThrow(/proveedor/);
  expect(() => readLine(false, "a", "100", "100")).toThrow(/Merma/);
  expect(() => readLine(true, "b", "10001", "0")).toThrow(/Porciones/);
  expect(() => times({ ...draft, active: "30", hourly: "-6" })).toThrow();
  expect(() => times({ ...draft, active: "10081", hourly: "0" })).toThrow();
});
it("conserva las revisiones y el valor en centavos sin modificar la receta de origen", () => {
  const recipe: Recipe = {
    id: "base",
    family: "x",
    revision: 2,
    name: "Pan",
    portions: 12,
    active: 30,
    waiting: 40,
    hourly: 605,
    extras: 15,
    steps: "Hornear",
    components: [{ recipe: "masa-v1", quantity: 1 }],
    ingredients: [
      {
        name: "Harina",
        id: "h",
        unit: "g",
        supplier: "Sol",
        quantity: 270,
        waste: 10,
        size: 500,
        cents: 150,
      },
    ],
  };
  const d = draftFor(recipe);
  const copy = draftFor(recipe);
  copy.name = "Pan con cacao";
  copy.lines[0].quantity = 180;
  expect(recipeBody(copy)).toMatchObject({ previous: undefined, name: "Pan con cacao", hourly: 605, ingredients: [{ offer: "h", quantity: 180 }], components: [{ recipe: "masa-v1", quantity: 1 }] });
  expect(recipe.ingredients[0].quantity).toBe(270);
  const body = recipeBody({ ...d, extras: "1,25" }, recipe.id);
  expect(body).toEqual({
    name: "Pan",
    previous: "base",
    portions: 12,
    active: 30,
    waiting: 40,
    hourly: 605,
    extras: 125,
    steps: "Hornear",
    ingredients: [{ offer: "h", quantity: 270, waste: 10 }],
    components: [{ recipe: "masa-v1", quantity: 1 }],
  });
  expect(recipe.extras).toBe(15);
});
it("admite exclusivamente subrecetas y evita duplicarlas", () => {
  const part = readLine(true, "a", "2", "0");
  expect(ingredients([part])).toEqual({ ingredients: [], components: [{ recipe: "a", quantity: 2 }] });
  expect(() => ingredients([part, part])).toThrow(/incluida/);
});
it("acepta los límites del servidor sin truncar la tanda", () => {
  const raw = Array.from({ length: 80 }, (_, i) => readLine(false, String(i), "100", "0"));
  const parts = Array.from({ length: 20 }, (_, i) => readLine(true, String(i), "1", "0"));
  const lines = [...raw, ...parts];
  const body = recipeBody({ ...draftFor(), name: "Prueba", active: "0", hourly: "0", lines });
  expect(body.ingredients).toHaveLength(80);
  expect(body.components).toHaveLength(20);
  expect(() => ingredients([...lines, raw[0]])).toThrow(/80/);
  expect(() => ingredients([...lines, readLine(true, "extra", "1", "0")])).toThrow(/20/);
});

it("calcula los totales por etapas sin sumar los tiempos anteriores", () => {
  const d = {
    ...draftFor(),
    active: "99",
    waiting: "20",
    hourly: "6",
    stages: [
      { instruction: " Mezclar ", kind: "active" as const, minutes: "15" },
      { instruction: "Hornear", kind: "waiting" as const, minutes: "30" },
      { instruction: "Cortar", kind: "active" as const, minutes: "5" },
    ],
  };
  expect(times(d)).toMatchObject({ active: 20, waiting: 30, hourly: 600 });
  expect(times(d).stages?.[0].instruction).toBe("Mezclar");
  expect(() => times({ ...d, stages: [{ ...d.stages[0], instruction: " " }] })).toThrow(/etapa 1/);
  expect(() => times({ ...d, stages: [...d.stages, { ...d.stages[0], minutes: "10080" }] })).toThrow(
    /10 080/,
  );
  expect(() => times({ ...d, stages: Array(31).fill(d.stages[0]) })).toThrow(/30/);
});

it("indica qué campo necesita corrección sin perder la etapa de edición", () => {
  const draft = draftFor();
  expect(() => basics(draft)).toThrow(expect.objectContaining({ key: "name" }));
  expect(() => basics({ ...draft, name: "Pan", portions: "0" })).toThrow(
    expect.objectContaining({ key: "portions" }),
  );
  expect(() => readLine(false, "a", "", "0")).toThrow(expect.objectContaining({ key: "quantity" }));
  expect(() => readLine(false, "a", "50", "100")).toThrow(expect.objectContaining({ key: "waste" }));
  expect(() => times({ ...draft, active: "20" })).toThrow(expect.objectContaining({ key: "hourly" }));
});

it("muestra el retiro real por preparación con merma", () => {
  expect(grossAmount(1, "u", 10)).toBe(2);
  expect(grossAmount(1, "u", 10, 9)).toBe(10);
  expect(grossAmount(1, "g", 10)).toBe(1.12);
  expect(grossAmount(250, "ml")).toBe(250);
});

it("calcula una tanda antes de guardar, redondeando al final e incluyendo la merma", () => {
  const inputs = new Map([
    ["a", { unit: "g", size: 1000, cents: 200 }],
    ["b", { unit: "u", size: 12, cents: 240 }],
  ]);
  const work = { active: 30, hourly: 450, extras: 35 };
  expect(
    draftCost(
      [
        { offer: "a", quantity: 250, waste: 0 },
        { offer: "b", quantity: 2, waste: 10 },
      ],
      inputs,
      work,
    ),
  ).toEqual({ cents: 370, labor: 225, materials: 110 });
  expect(draftCost(Array(5).fill({ offer: "a", quantity: 1, waste: 0 }), inputs, work)?.cents).toBe(261);
  expect(draftCost([{ recipe: "x", quantity: 2 }], inputs, work)).toBeNull();
  expect(draftCost([{ offer: "bad", quantity: 2, waste: 0 }], inputs, work)).toBeNull();
});

it("permite usar media tanda o un cuarto solo cuando son porciones enteras", () => {
  expect(partSizes(12).map(s => s.key)).toEqual(["12", "6", "3"]);
  expect(partSizes(10).map(s => s.key)).toEqual(["10", "5"]);
  expect(partSizes(7).map(s => s.key)).toEqual(["7"]);
  expect(readLine(true, "crema", partSizes(12)[1].key, "0")).toEqual({recipe: "crema", quantity: 6});
});
