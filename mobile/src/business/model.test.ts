import { expect, it } from "vitest";
import { money, numberField, offerLabel } from "./model";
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
