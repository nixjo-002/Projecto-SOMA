import { it, expect } from "vitest";
import { showRenewal, renewalStatus, renewalRequest } from "./renewals";
const plan = {
  plan: "personal",
  title: "Finanzas",
  previous: "1",
  months: 1,
  revision: 1,
  cents: 250,
  days: 0,
  ends: "2026-12-26",
  accessUntil: "2026-12-29",
  pending: false,
  paused: false,
  reason: null,
};
it("respeta la fecha de corte y la suspensión manual", () => {
  expect(renewalStatus(plan, plan.ends)).toContain("gracia");
  expect(renewalStatus(plan, plan.accessUntil)).toContain("Venció");
  expect(renewalStatus({ ...plan, paused: true }, plan.ends)).toContain("suspendido");
});
it("envía solo los datos de renovación y el comprobante", () => {
  expect(renewalRequest(plan, " ABC ", "image")).toEqual({
    plan: "personal",
    previous: "1",
    months: 1,
    revision: 1,
    cents: 250,
    reference: "ABC",
    proof: "image",
  });
});
it("shows the configured home reminder without hiding pending proofs", () => {
  expect(showRenewal({ ...plan, days: 10, reminder: 10 })).toBe(true);
  expect(showRenewal({ ...plan, days: 11, reminder: 10 })).toBe(false);
  expect(showRenewal({ ...plan, paused: true })).toBe(false);
  expect(showRenewal({ ...plan, days: 11, pending: true })).toBe(true);
});
