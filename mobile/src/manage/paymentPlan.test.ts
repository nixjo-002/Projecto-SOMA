import { expect, it } from "vitest";
import { allocation, cents, suggest } from "./paymentPlan";
const today = "2027-01-15";
const line = { id: "a", label: "Cuota", day: today, period: "2027-01", base: 2000, fine: 100 };
const lines = [line, { ...line, id: "b", day: "2027-02-15" }];
it("propone solo cargos vencidos o de hoy, sin anticipos", () => {
  const values = suggest(lines, today, cents("30,01"));
  expect(values).toEqual({ a: "21.00" });
  expect(allocation(lines, 3001, values)).toMatchObject({ valid: false, left: 901 });
  expect(allocation(lines, 3001, { ...values, b: "9,01" })).toMatchObject({ valid: true, balance: 1199 });
});
it("impide sobrepagos, cifras imprecisas y montos negativos", () => {
  for (const a of ["21.01", "1.999", "-1", "abc"])
    expect(allocation(lines, 2100, { a, b: "21" }).invalid).toBe(true);
  expect(allocation(lines, 0, {}).valid).toBe(false);
});
