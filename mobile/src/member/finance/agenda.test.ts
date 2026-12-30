import { expect, it } from "vitest";
import { agendaItems } from "./agenda";
import type { ForecastMonth, MyFinance } from "./types";

const data = {
  plans: [
    { id: "late", planned_on: "2026-11-22", status: "planned" },
    { id: "paid", planned_on: "2026-12-18", status: "completed" },
    { id: "later", planned_on: "2027-04-15", status: "planned" },
  ],
  obligations: [{ id: "bill", due_on: "2027-01-01", frequency: "monthly" }],
  goals: { goals: [{ id: "a", target_on: null }, { id: "b", target_on: "2027-05-01" }] },
} as unknown as MyFinance;

it("conserva todas las fechas y solo arrastra atrasos al mes actual", () => {
  expect(agendaItems(data, "2026-12-30").map(r => r.key)).toEqual(["plate", "obill", "plater", "gb", "ga"]);
  expect(agendaItems(data, "2026-12-30", { month: "2026-12", savings: [] } as unknown as ForecastMonth).map(r => r.key)).toEqual(["plate"]);
});

it("muestra la deuda de abril y las sugerencias sin duplicar ni habilitar cuotas futuras", () => {
  const month = { month: "2027-04", savings: [{ goalId: "b", amount: 25 }],
    movements: [{ date: "2027-04-15", amount: -1280 }, { obligationId: "bill", date: "2027-04-01", futureSeries: true, amount: -12.32 }],
  } as ForecastMonth;
  const items = agendaItems(data, "2026-12-30", month);
  expect(items.map(i => i.key)).toEqual(["rbill/2027-04-01", "plater", "gb"]);
  expect(items[0].obligation).toBeUndefined();
  expect(items[0].future).toBe(true);
  expect(items[2].suggested).toBe(25);
});
