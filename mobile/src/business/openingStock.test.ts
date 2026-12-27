import { it, expect } from "vitest";
import { openingStock } from "./openingStock";
const flour = { unit: "g", size: 1000, cents: 200 };
it("valora solo la parte disponible y acepta coma decimal", () => {
  expect(openingStock(flour, "750", "g", "")).toEqual({ amount: 75000, cents: 150 });
  expect(openingStock(flour, "0,75", "kg", "")).toEqual({ amount: 75000, cents: 150 });
  expect(openingStock({ ...flour, unit: "ml" }, "1.5", "L", "2,75")).toEqual({ amount: 150000, cents: 275 });
});
it("redondea el valor del lote completo y rechaza unidades incompatibles", () => {
  const eggs = { unit: "u", size: 12, cents: 250 };
  expect(openingStock(eggs, "6", "u", "").cents).toBe(125);
  expect(() => openingStock(eggs, "1.5", "u", "")).toThrow();
  expect(() => openingStock(flour, "2", "L", "")).toThrow();
  expect(() => openingStock(flour, "0", "g", "")).toThrow();
  expect(() => openingStock(flour, "500", "g", "0")).toThrow();
});
