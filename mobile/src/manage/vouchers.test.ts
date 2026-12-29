import { expect, it } from "vitest";
import { voucherIndex, matchesVoucher } from "./vouchers";
it("encuentra un anticipo por fecha del depósito o mes de la cuota y por socio", () => {
  const index = voucherIndex({
    id: "1",
    day: "2026-12-23",
    total: 40,
    bank: "Pichincha",
    reference: "0097",
    names: ["Pérez - Juan", "Paz - Ana"],
    labels: ["Aporte"],
    periods: ["2027-01"],
    count: 2,
    adjusted: [],
  });
  for (const query of ["juan perez", "Ana enero 2027", "2027-01", "DICIEMBRE 2026", "0097 pichincha", ""])
    expect(matchesVoucher(index, query)).toBe(true);
  expect(matchesVoucher(index, "Ana febrero")).toBe(false);
});
