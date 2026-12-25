import { describe, expect, it } from "vitest";
import { agendaMonths, outlookBars, outlookStatus } from "./planner";
import type { ForecastMonth, Obligation, Plan } from "./types";

const month = (key: string, free: number, movements: ForecastMonth["movements"] = []): ForecastMonth => ({
  month: key, opening: 0, income: 0, expense: 0, bank: free, ownBank: free, free, reserved: 0, savings: [], movements, groups: [],
});

describe("outlookStatus", () => {
  it("avisa el primer movimiento que deja la parte en banco en negativo", () => {
    const status = outlookStatus([
      month("2027-01", 100),
      month("2027-02", -20, [{ description: "Matrícula", date: "2027-02-10", amount: -300, balance: -20 }]),
      month("2027-03", -50, [{ description: "Arriendo", date: "2027-03-01", amount: -30, balance: -50 }]),
    ]);
    expect(status).toEqual({ kind: "short", month: "2027-02", date: "2027-02-10", description: "Matrícula", balance: -20 });
  });

  it("si el banco alcanza pero no lo apartado para metas, lo dice aparte", () => {
    expect(outlookStatus([month("2027-01", 40), month("2027-02", -15)])).toEqual({ kind: "reserved", month: "2027-02", free: -15 });
  });

  it("si todo alcanza, da el mes con menos dinero libre", () => {
    expect(outlookStatus([month("2027-01", 40), month("2027-02", 25), month("2027-03", 90)])).toEqual({ kind: "ok", month: "2027-02", free: 25 });
  });

  it("sin proyección no dice nada", () => {
    expect(outlookStatus([])).toBeNull();
  });
});

describe("outlookBars", () => {
  it("sin negativos todo va sobre el cero, proporcional al mayor", () => {
    const { split, bars } = outlookBars([month("2027-01", 50), month("2027-02", 100)]);
    expect(split).toBe(1);
    expect(bars.map((b) => b.size)).toEqual([0.5, 1]);
  });

  it("con negativos reparte el alto entre los dos lados", () => {
    const { split, bars } = outlookBars([month("2027-01", 75), month("2027-02", -25)]);
    expect(split).toBe(0.75);
    expect(bars.map((b) => [b.negative, b.size])).toEqual([[false, 1], [true, 1]]);
  });

  it("todo en cero no divide entre cero", () => {
    const { split, bars } = outlookBars([month("2027-01", 0)]);
    expect(split).toBe(1);
    expect(bars[0].size).toBe(0);
  });
});

describe("agendaMonths", () => {
  const obligation = (id: string, due: string, extra: Partial<Obligation> = {}): Obligation =>
    ({ id, kind: "expense", description: id, amount: "10.00", frequency: "monthly", due_on: `${due}T05:00:00.000Z`, ...extra }) as Obligation;
  const plan = (id: string, day: string, status: Plan["status"] = "planned"): Plan =>
    ({ id, kind: "income", description: id, amount: "5.00", planned_on: day, status }) as Plan;

  it("junta pagos y planes por fecha; lo atrasado va al mes actual", () => {
    const months = agendaMonths(
      [obligation("Arriendo", "2027-02-01"), obligation("Luz", "2026-12-20", { frequency: "one_time" })],
      [plan("Sueldo", "2027-01-15"), plan("Viejo", "2027-01-10", "completed")],
      "2027-01-05",
    );
    expect(months.map((m) => [m.month, m.items.map((i) => i.description)])).toEqual([
      ["2027-01", ["Luz", "Sueldo"]],
      ["2027-02", ["Arriendo"]],
    ]);
    expect(months[0].items[0]).toMatchObject({ late: true, repeats: false });
    expect(months[1].items[0]).toMatchObject({ late: false, repeats: true, amount: 10 });
  });
});
