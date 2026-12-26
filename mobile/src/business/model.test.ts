import { expect, it } from "vitest";
import { money, numberField, offerLabel, latest, recipeChoices, type Recipe } from "./model";
it("lee USD sin recortar los decimales de más", () => {
  expect(numberField("1,15", "Precio", true)).toBe(115);
  expect(money(-310)).toBe("-$3.10");
  for (const value of ["", "-1", "1.125", "1e2", "0"])
    expect(() => numberField(value, "Precio", true)).toThrow();
  expect(() => numberField("1.5", "Piezas")).toThrow();
});
it("compara presentaciones por kg", () => {
  expect(
    offerLabel({
      id: "a",
      name: "Cacao",
      unit: "g",
      size: 500,
      cents: 450,
      supplier: "Valle",
      created_at: "",
    }),
  ).toContain("$9.00 por kg");
});

it("mantiene la receta de la ficha junto a la última versión sin duplicar opciones", () => {
  const old: Recipe = {
    id: "a",
    name: "Crema",
    family: "x",
    revision: 1,
    steps: "",
    active: 0,
    waiting: 0,
    portions: 1,
    hourly: 0,
    extras: 0,
    ingredients: [],
    components: [],
  };
  const current = { ...old, id: "b", revision: 2 };
  const all = [old, current];
  expect(latest(all)).toEqual([current]);
  expect(recipeChoices(all, "a").map((i) => i.key)).toEqual(["a", "b"]);
  expect(recipeChoices(all, "b").map((i) => i.key)).toEqual(["b"]);
  expect(recipeChoices(all, "", "x")).toEqual([]);
});
