import { expect, it } from "vitest";
import { agendaItems, agendaRows } from "./agenda";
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

it("filtra 200 pendientes sin perder identificadores ni mezclar abonos con proyecciones", () => {
  const plans = Array.from({ length: 200 }, (_, i) => ({
    id: String(i), kind: i % 2 ? "income" : "expense", status: "planned",
    amount: "8.00", partial_paid: "2.00", planned_on: "2026-12-31",
  }));
  const all = agendaItems({ plans, obligations: [] } as unknown as MyFinance, "2026-12-31");
  const rows = agendaRows(all, "2026-12-31", "expense");
  expect(rows).toHaveLength(100);
  expect(rows.at(-1)?.item.plan).toBe(plans[198]);
  expect(agendaRows(all, "2026-12-30", "all", "expense")).toEqual([]);
  expect(agendaRows(all, "2026-12-31", "all", "income")).toHaveLength(100);
});

it("conserva la primera sugerencia de cada meta y omite entradas sin identificador", () => {
  const month = { month: "2027-02", savings: [{ amount: 15 }, { goalId: "a", amount: 4 }, { goalId: "a", amount: 5 }] } as ForecastMonth;
  const rows = agendaRows(agendaItems(data, "2026-12-30", month), "2026-12-30", "goal");
  expect(rows.map(r => [r.item.key, r.item.suggested])).toEqual([["ga", 4]]);
});
