import { it, expect } from "vitest";
import { canSubmit, showRenewal, renewalStatus, renewalRequest } from "./renewals";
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
it("separa la primera contratación de las renovaciones y vincula las instrucciones", () => {
  const offer = {
    ...plan,
    previous: "0",
    ends: null,
    accessUntil: null,
    instructions: "Datos de prueba",
    instructionRevision: 3,
  };
  expect(showRenewal(offer)).toBe(false);
  expect(showRenewal({ ...offer, reason: "Corregir" })).toBe(true);
  expect(renewalStatus(offer, plan.ends)).toContain("aprueba");
  expect(canSubmit(offer)).toBe(true);
  expect(canSubmit({ ...offer, instructions: " " })).toBe(false);
  expect(canSubmit({ ...offer, pending: true })).toBe(false);
  expect(renewalRequest(offer, " ABC ", "foto")).toMatchObject({
    previous: "0",
    reference: "ABC",
    instructionRevision: 3,
  });
  expect(canSubmit({ ...plan, days: 8 })).toBe(false);
  expect(canSubmit({ ...plan, days: 7 })).toBe(true);
});

it("explica el fin de la prueba y no lo presenta como un cobro", () => {
  expect(renewalStatus({ ...plan, trial: 14, days: 2 }, "2026-12-24")).toContain(
    "26/12/2026 sin cobro automático",
  );
});
