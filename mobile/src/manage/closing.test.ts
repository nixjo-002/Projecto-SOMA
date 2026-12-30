import { expect, it } from "vitest";
import { managementLocation, groupBackPath, nativeClosing, nativeRoster, nativeReportSlug } from "../management";
import { decimal, total, availableActions, type Charge } from "./closing";
const origin = "https://example.test";
const id = "aaaa0000-1234-4123-9123-000000000000";
const row: Charge = {
  id,
  amount: 0.1,
  fine: 0.05,
  period: "2027-01",
  day: "2027-01-15",
  label: "Cuota",
  type: "fee",
};
it("solo abre los cierres reconocidos y vuelve a la pestaña original", () => {
  for (const tab of ["overview", "reportes", "pagos"]) {
    const root = "/admin/groups/sol?tab=" + tab;
    const at = (suffix: string) => managementLocation(origin + root + suffix, origin);
    const member = at("&member=" + id);
    expect(nativeClosing(member)).toEqual({ slug: "sol", id });
    expect(nativeRoster(member)).toBeNull();
    expect(nativeReportSlug(member)).toBeNull();
    expect(groupBackPath(member)).toBe(root);
    expect(nativeClosing(at(""))).toBeNull();
    expect(nativeClosing(at("&member=abc"))).toBeNull();
    expect(nativeClosing(at("&view=closeout"))?.slug).toBe(tab === "reportes" ? "sol" : undefined);
  }
});
it("suma centavos con multa incluida una sola vez y valida importes", () => {
  expect(total([row, { ...row, amount: 0.2 }])).toBe(0.3);
  expect(decimal(" 1,03 ")).toBe(1.03);
  for (const value of ["-1", "1.234", "1e2", "", ".2", "1,1.0"]) expect(decimal(value)).toBeNaN();
});
it("separa los ajustes por tipo y préstamo", () => {
  const interest = { ...row, type: "loan_interest", loan: "a" };
  expect(availableActions([]).omit).toBe(false);
  expect(availableActions([row]).omit).toBe(true);
  expect(availableActions([row, interest]).omit).toBe(false);
  expect(availableActions([interest]).waive).toBe(true);
  expect(availableActions([interest, { ...interest, loan: "b" }]).waive).toBe(false);
  expect(availableActions([{ ...interest, type: "loan_capital" }]).consolidate).toBe(true);
});
