import { it, expect } from "vitest";
import { changes, hint, valid, inputs } from "./groupSettings";
const fees = { enabled: true, amount: "20", skipDecember: true, fineType: "none", paymentDayOfMonth: "15" };
it("explica diciembre y pide solo los datos de la multa seleccionada", () => {
  expect(hint("fees", fees)).toContain("sin diciembre");
  expect(inputs("fees", fees)).toEqual(["amount", "paymentDayOfMonth"]);
  expect(valid("fees", { ...fees, fineType: "fixed" })).toBe(false);
  expect(valid("fees", { ...fees, fineType: "fixed", fineAmount: "1.50" })).toBe(true);
  expect(inputs("adminFee", fees)).toEqual(["amount", "paymentDayOfMonth"]);
});
it("no presenta cambios ocultos como guardados", () => {
  expect(changes("fees", fees, { ...fees, amount: "35", enabled: false })).toEqual([
    { label: "Activado", value: "Sí → No" },
  ]);
  expect(changes("fees", fees, { ...fees, amount: "25" })[0].value).toBe("20 → 25");
});
it("respeta límites y fechas", () => {
  expect(valid("fees", { ...fees, paymentDayOfMonth: "32" })).toBe(false);
  expect(valid("fees", { ...fees, amount: "-1" })).toBe(false);
  expect(valid("annual", { rewardPercent: 51 })).toBe(false);
  expect(valid("limit", { limit: 0 })).toBe(true);
});
