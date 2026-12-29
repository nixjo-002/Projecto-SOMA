import { expect, it } from "vitest";
import { cashChecks, fundingSummary, reconcileCash } from "./adminFinance";
import { demoAdmin, demoShares } from "./demoAdmin";

const audit = demoAdmin.audit!;
const ventures = demoAdmin.ventures!;
it("explica la diferencia entre caja y capital sin duplicar gestión", () => {
  const r = reconcileCash(audit, demoAdmin.sources.vouchers);
  expect(r.difference).toBe(-70);
  expect(r.residual).toBe(0);
  expect(r.adjustments["Otros ajustes de asignación"]).toBe(0);
});
it("conserva centavos con adelantos y detecta diferencias", () => {
  const adjusted = {
    ...audit,
    physical: 1420.02,
    cash: { ...audit.cash, cash: 1349.91, adminFeeAdvances: 0.09 },
  };
  expect(reconcileCash(adjusted, 4800.02).residual).toBe(0);
  expect(reconcileCash(adjusted, 4800).residual).toBe(-0.02);
});
it("concilia la financiación del ejemplo por bolsa y por operación", () => {
  expect(fundingSummary(ventures)).toEqual({
    total: 3800,
    gaps: 0,
    sources: { fee: 3000, extra: 600, agasajo: 200 },
  });
  for (const v of ventures) {
    const shares = demoShares[v.id];
    expect(shares.reduce((s, r) => s + r.funded, 0)).toBe(v.principal);
    expect(shares.reduce((s, r) => s + r.capitalReturned, 0)).toBe(v.capitalReturned);
    expect(shares.reduce((s, r) => s + r.earned, 0)).toBe(v.earned);
  }
  expect(fundingSummary(ventures.filter((v) => v.kind === "loan")).total).toBe(demoAdmin.loans.lent);
});
it("cuenta solo la financiación registrada si faltan participaciones", () => {
  expect(fundingSummary([{ ...ventures[0], byBucket: { fee: 199.99 } }])).toEqual({
    total: 199.99,
    gaps: 1,
    sources: { fee: 199.99 },
  });
  expect(fundingSummary([]).total).toBe(0);
});

it("distingue la gestión pendiente de una diferencia sin explicar", () => {
  const data = { ...audit, physical: 92, management: 12, payouts: 0, unallocated: 0, capitalDifference: 0,
    cash: { ...audit.cash, cash: 80, totalCollected: 80, adminFeeAdvances: 0 } };
  expect(cashChecks(data, 92)).toMatchObject({ alerts: [], residual: 0, difference: -12 });
  expect(cashChecks({ ...data, unallocated: 1 }, 92).alerts[0]).toContain("sin asignar");
  expect(cashChecks({ ...data, unallocated: -1 }, 92).alerts[0]).toContain("supera");
  expect(cashChecks({ ...data, physical: 92.01 }, 92).alerts).toHaveLength(1);
});
