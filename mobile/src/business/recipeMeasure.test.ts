import { expect, it } from "vitest";
import { amountChoices, measureIngredient, switchMeasure } from "./recipeMeasure";
import { draftCost } from "./recipeDraft";
const half = { large: true, quantity: "0,5", waste: "0" };
it("cambia de kilos a gramos sin reinterpretar el peso ni perder las dos medidas", () => {
  const line = { ...half, quantity: "0,45", before: "0,5" };
  const grams = switchMeasure(line, false);
  expect(grams).toMatchObject({ quantity: "450", before: "500" });
  expect(switchMeasure(grams, true)).toEqual(line);
  const result = measureIngredient("h", "g", line);
  expect(result).toEqual({ entry: { offer: "h", quantity: 450, waste: 10 }, gross: 500, approximate: false });
  expect(
    draftCost([result.entry], new Map([["h", { size: 1000, cents: 200, unit: "g" }]]), {
      active: 0,
      hourly: 0,
      extras: 0,
    })?.cents,
  ).toBe(100);
});
it("convierte hasta el mililitro y conserva la pérdida manual", () => {
  expect(measureIngredient("l", "ml", { ...half, quantity: ".125", waste: "20" }).entry).toMatchObject({
    quantity: 125,
    waste: 20,
  });
  expect(measureIngredient("l", "ml", { ...half, quantity: "0,001" }).gross).toBe(1);
});
it("indica si el porcentaje entero cambia la cantidad bruta", () => {
  expect(measureIngredient("h", "g", { quantity: "333", before: "500", waste: "0" }).approximate).toBe(true);
  expect(measureIngredient("h", "g", { quantity: "500", before: "500", waste: "10" }).entry.waste).toBe(0);
});
it("rechaza cantidades imposibles sin truncar", () => {
  for (const quantity of ["0", "1.0001", "-1", "10001", "1e3"])
    expect(() => measureIngredient("h", "g", { ...half, quantity })).toThrow();
  expect(() => measureIngredient("h", "g", { ...half, before: "0,4" })).toThrow(/inicial/);
  expect(() => measureIngredient("h", "g", { ...half, before: "" })).toThrow();
  expect(() => measureIngredient("u", "u", half)).toThrow();
  expect(() => measureIngredient("u", "u", { ...half, large: false })).toThrow();
});
it("no añade un huevo por redondear la pérdida de uno entre seis", () => {
  const result = measureIngredient("h", "u", { quantity: "5", before: "6", waste: "0" });
  expect(result.gross).toBe(6);
  expect(result.entry.waste).toBe(16);
  expect(result.approximate).toBe(false);
});

it("sugiere cantidades ya usadas antes de fracciones exactas del envase", () => {
  expect(amountChoices("g", 500, false, [220, 220, 180])).toEqual([
    { key: "220", label: "220 g" },
    { key: "180", label: "180 g" },
    { key: "125", label: "125 g" },
  ]);
  expect(amountChoices("u", 12, false, [4, 0, 2.5]).map((x) => x.key)).toEqual(["4", "1", "2"]);
  expect(amountChoices("ml", 333, false, [])).toEqual([{ key: "333", label: "333 ml" }]);
  for (const option of amountChoices("ml", 1000, true, [125])) {
    const measured = measureIngredient("l", "ml", { ...half, quantity: option.key });
    expect([125, 250, 500]).toContain(measured.entry.quantity);
  }
});
