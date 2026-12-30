import { canSubmit, renewalStatus, showRenewal } from "./renewals";
import { expect, it } from "vitest";
import { nextServiceCheck, subscriptionAlarms } from "./subscriptionSchedule";
import type { Renewal } from "./renewals";

const plan: Renewal = {
  plan: "business",
  title: "Gestión",
  months: 1,
  revision: 1,
  cents: 375,
  previous: "15",
  days: 12,
  ends: "2027-01-05",
  accessUntil: "2027-01-08",
  paused: false,
  pending: false,
  reason: null,
  reminder: 10,
};
const morning = (day: string) => String(Date.parse(day + "T14:00:00Z"));
const now = Date.parse("2026-12-24T15:00:00Z");
it("avisa antes de vencer y el último día de gracia, una sola vez por fecha", () => {
  expect(subscriptionAlarms([plan, { ...plan, plan: "personal" }], now)).toEqual([
    morning("2026-12-26"),
    morning("2027-01-07"),
  ]);
  expect(subscriptionAlarms([{ ...plan, reminder: 1, accessUntil: plan.ends }], now)).toEqual([
    morning("2027-01-04"),
  ]);
});
it("excluye altas, pausas, comprobantes pendientes y alarmas pasadas", () => {
  for (const patch of [{ paused: true }, { pending: true }, { previous: "0" }, { ends: null }])
    expect(subscriptionAlarms([{ ...plan, ...patch }], now)).toEqual([]);
  expect(subscriptionAlarms([plan], Number(morning("2027-01-07")))).toEqual([]);
});
it("sustituye las fechas al renovar y conserva la baja de Web aunque Gestión ya se renovó", () => {
  const renewed = { ...plan, ends: "2027-02-05", accessUntil: "2027-02-05", webUntil: "2027-01-05" };
  expect(subscriptionAlarms([renewed], now)).toEqual(["2027-01-04", "2027-01-26", "2027-02-04"].map(morning));
});
it("actualiza al cambiar el día en Ecuador y limita las consultas a solicitudes pendientes", () => {
  expect(nextServiceCheck(Date.parse("2027-01-01T04:59:55Z"), false)).toBe(6000);
  expect(nextServiceCheck(now, true)).toBe(30000);
  expect(nextServiceCheck(now, false)).toBe(14 * 3600000 + 1000);
});

it("una cortesía automática no pide dinero ni programa vencimientos", () => {
  const free = { ...plan, days: 1, autoRenew: true };
  expect(subscriptionAlarms([free], now)).toEqual([]);
  expect(canSubmit(free)).toBe(false);
  expect(showRenewal(free)).toBe(false);
  const next = { ...free, courtesyRenewed: true, days: 30 };
  expect(showRenewal(next)).toBe(true);
  expect(renewalStatus(next, "2026-12-06")).toContain("sin cobro");
});
