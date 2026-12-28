import { expect, it } from "vitest";
import { quoteDetails } from "./quoteDetails";
import { quoteTotals } from "./guidance";

it("cotiza el adicional por unidad incluso si el cliente no paga un recargo", () => {
  const fields = { addon: " Rosas ", cost: "3,00", charge: "5" };
  expect(quoteDetails(fields).extra).toEqual({ name: "Rosas", cost: 300, charge: 500 });
  expect(quoteTotals("2", "28", 120, fields.charge)?.sale).toBe(6600);
  expect(quoteDetails({ ...fields, charge: "" }).extra?.charge).toBe(0);
  expect(quoteDetails({}).extra).toBeUndefined();
  expect(() => quoteDetails({ cost: "2" })).toThrow();
  expect(() => quoteDetails({ ...fields, cost: "-1" })).toThrow();
});
it("conserva una fecha tentativa y respeta la selección del cliente", () => {
  const fields = { day: "2090-04-05", notes: " Rosas ", client: "Sol" };
  expect(quoteDetails(fields)).toMatchObject({ ...fields, notes: "Rosas" });
  expect(quoteDetails({ ...fields, customer: "id" })).toMatchObject({ customer: "id", client: undefined });
});
