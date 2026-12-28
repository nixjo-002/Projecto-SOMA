// Copia de mobile/src/business/stockBatch.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { batchInput, suggestedYield } from "./stockBatch";
it("separa las tandas de las porciones reales", () => {
  expect(suggestedYield("2", 4)).toBe("8");
  expect(batchInput("r", 1, "2", "7", "", "2026-12-27")).toMatchObject({
    recipe: "r",
    version: 1,
    produced: 7,
    batches: 2,
  });
});
it("rechaza tandas parciales, cantidades vacías y caducidades imposibles", () => {
  for (const count of ["", "0", "1.5", "10001"]) {
    expect(suggestedYield(count, 4)).toBe("");
    expect(() => batchInput("r", 1, count, "4", "", "2026-12-27")).toThrow();
  }
  for (const expiry of ["2026-12-26", "2027-02-30"])
    expect(() => batchInput("r", 1, "1", "4", expiry, "2026-12-27")).toThrow();
  expect(() => batchInput("r", 1, "1", "0", "", "2026-12-27")).toThrow();
});
