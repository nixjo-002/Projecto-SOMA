import { describe, expect, it } from "vitest";
import { serviceChange, serviceState, paymentOptions, type Entry } from "./services";

const plan = {
  code: "web",
  service: "business",
  title: "Con web",
  months: 3,
  cents: 750,
  revision: 2,
  grace: 2,
};
const options = [plan, { ...plan, code: "business", cents: 375 }];
const last: Entry = {
  id: "9007199254740993",
  target: "u",
  service: "business",
  plan: "web",
  ends: "2026-12-26",
  accessUntil: "2026-12-28",
  action: "payment",
  cents: 750,
  recordedOn: "2026-09-26",
  reference: "123",
};
describe("admin services", () => {
  it("distinguishes legacy profiles, pauses and exclusive deadlines", () => {
    expect(serviceState("2026-12-25")).toBe("Sin contrato registrado");
    expect(serviceState("2026-12-25", last)).toBe("Activo");
    expect(serviceState(last.ends, last)).toBe("En gracia");
    expect(serviceState(last.ends, { ...last, action: "pause" })).toBe("Pausado");
    expect(serviceState(last.accessUntil, { ...last, action: "pause" })).toBe("Vencido");
  });
  it("allows switching business tiers only after the paid term", () => {
    expect(paymentOptions(options, "2026-12-25", last)).toEqual([plan]);
    expect(paymentOptions(options, last.ends, last)).toEqual(options);
  });
  it("binds a payment to the displayed revision, owner, date and exact event id", () => {
    expect(serviceChange("u", last.ends, plan, last, "payment", " 234 ")).toEqual({
      target: "u",
      today: last.ends,
      plan: "web",
      months: 3,
      cents: 750,
      units: 1,
      action: "payment",
      reference: "234",
      revision: 2,
      previous: last.id,
    });
    expect(serviceChange("u", last.ends, plan, undefined, "payment", "123").previous).toBe("0");
  });
});
