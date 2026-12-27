import { expect, it } from "vitest";
import { quoteComparison } from "./quoteComparison";
it("compara los importes en la misma escala y admite costo cero", () => {
  expect(quoteComparison({ sale: 500, cost: 310, quantity: 2 })).toEqual({
    loss: false,
    minimum: 155,
    salePercent: 100,
    costPercent: 62,
  });
  expect(quoteComparison({ sale: 500, cost: 0, quantity: 2 }).costPercent).toBe(0);
});
it("redondea hacia arriba el precio necesario para cubrir el costo de toda la tanda", () => {
  const result = quoteComparison({ sale: 1800, cost: 2110, quantity: 12 });
  expect(result).toMatchObject({ loss: true, minimum: 176, costPercent: 100 });
  expect(result.salePercent).toBeCloseTo(85.31);
  expect(quoteComparison({ sale: 401, cost: 401, quantity: 1 })).toEqual({
    loss: false,
    minimum: 401,
    costPercent: 100,
    salePercent: 100,
  });
});
