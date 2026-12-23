import { expect, it } from "vitest";
import { breakdown, reconciles, reversalEntries } from "./paymentSummary";

const entries = reversalEntries([
  { id: "a", type: "loan_capital", amount: 10.01, fine: 0.01 },
  { id: "b", type: "loan_interest", amount: 1, fine: 0.1 },
  { id: "c", type: "fine", amount: 0.2, fine: 0 },
]);

it("reconcilia las multas independientes y las incluidas una sola vez", () => {
  expect(breakdown(entries)).toEqual([["Capital", 1000], ["Multas", 31], ["Intereses", 90]]);
  expect(reconciles(1121, entries)).toBe(true);
});
it("no inventa el capital de una cuota combinada", () => {
  expect(breakdown([{ ...entries[1], type: "loan_payment" }])).toEqual([["Cuota de préstamo", 90], ["Multas", 10]]);
});
it("rechaza diferencias de un centavo, duplicados y multas mayores que el pago", () => {
  expect(reconciles(1120, entries)).toBe(false);
  expect(reconciles(200, [entries[1], entries[1]])).toBe(false);
  expect(reconciles(100, [{ ...entries[1], fine: 101 }])).toBe(false);
});
