import { it, expect } from "vitest";
import { planChanges, welcomeOffer, previewPlan } from "./planPricing";

const plan = {
  code: "web",
  title: "Mi negocio con web",
  service: "business",
  revision: 2,
  cents: 750,
  months: 1,
  grace: 3,
  promo: 125,
  promo_end: "2027-01-01",
};
const today = "2026-12-31";

it("mantiene la fecha de fin al editar un plan con oferta y separa la renovación", () => {
  const offer = welcomeOffer(plan, today)!;
  expect(offer).toMatchObject({ first: 625, days: 2 });
  expect(previewPlan(today, "8,00", "3", "0", "7", true, "1,25", String(offer.days))).toMatchObject({
    first: 675,
    cents: 800,
    months: 3,
    grace: 0,
    promo_end: plan.promo_end,
  });
});
it("incluye el último día de la promoción y excluye ofertas vencidas", () => {
  expect(welcomeOffer(plan, "2027-01-01")?.days).toBe(1);
  expect(welcomeOffer(plan, "2027-01-02")).toBeNull();
});
it("desactivar el descuento ignora campos previos y nunca resta del precio normal", () => {
  expect(previewPlan(today, "7.50", "1", "3", "7", false, "1.25", "2")).toMatchObject({
    first: 750,
    cents: 750,
    promo: 0,
    promoDays: 0,
    promo_end: null,
  });
});
it("bloquea ofertas incompletas o incompatibles con un precio nuevo y plazos inválidos", () => {
  for (const [amount, days] of [
    ["", ""],
    ["", "2"],
    ["1", ""],
    ["2", "7"],
  ])
    expect(previewPlan(today, "2", "1", "3", "7", true, amount, days)).toBeNull();
  expect(previewPlan(today, "7.50", "1", "31", "7", false, "", "")).toBeNull();
});
it("muestra únicamente los cambios y distingue retirar una oferta de cambiar el precio", () => {
  const format = (n: number) => String(n);
  expect(planChanges(plan, plan, format)).toEqual([]);
  expect(planChanges(plan, { ...plan, grace: 0 }, format)).toEqual([
    { label: "Gracia", value: "3 días → Sin gracia" },
  ]);
  expect(planChanges(plan, { ...plan, promo: 0 }, format)).toEqual([
    { label: "Primer pago", value: "625 hasta el 01/01/2027 → Sin oferta" },
  ]);
  expect(planChanges(plan, { ...plan, cents: 800 }, format).map((x) => x.label)).toEqual([
    "Tarifa",
    "Primer pago",
  ]);
});
