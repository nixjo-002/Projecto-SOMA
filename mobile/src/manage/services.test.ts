import { describe, expect, it } from "vitest";
import {
  campaign,
  conversions,
  planTerms,
  benefit,
  serviceChange,
  serviceState,
  paymentOptions,
  type Entry,
} from "./services";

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

it("accepts decimal commas and bounds all plan settings", () => {
  expect(planTerms("2,05", "36", "0", "30")).toEqual({ cents: 205, months: 36, grace: 0, reminder: 30 });
  for (const price of ["0", "2.001", "1e3", "100000.01", "-2"])
    expect(planTerms(price, "1", "0", "7")).toBeNull();
  for (const [months, grace, reminder] of [
    ["37", "0", "1"],
    ["1", "", "1"],
    ["1", "31", "1"],
    ["1", "3", "0"],
    ["1", "3", "31"],
  ])
    expect(planTerms("2", months, grace, reminder)).toBeNull();
});
it("keeps free access separate from discounts and resets benefits for standard payments", () => {
  expect(benefit("discount", 750, "7,50", "Promo")).toBeNull();
  expect(benefit("discount", 750, "2", " ")).toBeNull();
  expect(benefit("discount", 750, "0,50", " Promo ")).toEqual({ discount: 50, reason: "Promo" });
  expect(benefit("courtesy", 750, "", "Invitación")).toEqual({ discount: 750, reason: "Invitación" });
  expect(benefit("standard", 750, "2", "Invitación")).toEqual({ discount: 0, reason: "" });
});

it("aplica la promoción en días de calendario, incluido el primero", () => {
  expect(campaign("2026-12-31", 750, "1,25", "2")).toEqual({
    promo: 125,
    promoDays: 2,
    promo_end: "2027-01-01",
  });
  expect(campaign("2026-12-31", 750, "", "")).toMatchObject({ promo: 0, promo_end: null });
  for (const [amount, days] of [
    ["7.50", "1"],
    ["0", "7"],
    ["2", "366"],
    ["", "3"],
    ["2", ""],
  ])
    expect(campaign("2026-12-31", 750, amount, days)).toBeNull();
});

it("cuenta titulares por plan y evita duplicar renovaciones", () => {
  const trial = { ...last, action: "courtesy" as const, trial: 14, cents: 0 };
  expect(conversions([last], "web").percent).toBeNull();
  expect(
    conversions(
      [last, last, trial, { ...trial, target: "b" }, { ...last, plan: "business", target: "b" }],
      "web",
    ),
  ).toEqual({ trials: 2, converted: 1, percent: 50 });
});
