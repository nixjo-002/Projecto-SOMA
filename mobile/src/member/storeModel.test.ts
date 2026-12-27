import { expect, it } from "vitest";
import { budgetExample, features, firstSteps, orderExample, storePlans } from "./storeModel";
import type { Renewal } from "./renewals";
const p: Renewal = {
  plan: "web",
  previous: "0",
  title: "Mi negocio con web",
  cents: 2250,
  months: 3,
  revision: 1,
  days: 0,
  paused: false,
  pending: false,
  reason: null,
  ends: null,
  accessUntil: null,
};
it("ordena las ofertas sin alterar precios ni ofrecer contratos en revisión", () => {
  const input = [
    p,
    { ...p, plan: "personal" },
    { ...p, plan: "business", pending: true },
    { ...p, plan: "group" },
    { ...p, previous: "1" },
  ];
  expect(storePlans(input)).toEqual([input[1], p]);
  expect(input[0].months).toBe(3);
});
it("la web incluye la gestión y no incorpora finanzas personales", () => {
  for (const feature of features.filter((f) => f.plans.includes("business")))
    expect(feature.plans).toContain("web");
  expect(features.filter((f) => f.plans.includes("personal"))).toHaveLength(1);
});
it("mantiene centavos y descuenta una sola vez el empaque del pedido", () => {
  expect(orderExample(6)).toEqual({ sale: 1500, cost: 970, profit: 530 });
  expect(orderExample(12).profit).toBe(1160);
  expect(budgetExample(8500)).toEqual({ income: 65000, spent: 40500, balance: 24500 });
});
it("ofrece primeros pasos solo tras el alta aprobada de un servicio vigente", () => {
  const active = { ...p, previous: "52", days: 30, enrolled: true, renewed: true };
  expect(firstSteps(active)?.route).toBe("/socio/negocio");
  expect(firstSteps({ ...active, plan: "personal" })?.route).toBe("/socio/finanzas");
  for (const change of [{ paused: true }, { days: 0 }, { pending: true }, { enrolled: false }])
    expect(firstSteps({ ...active, ...change })).toBeNull();
});
