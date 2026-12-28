import { expect, it } from "vitest";
import { cashMonth, cashRows, periodDetail } from "./cashMonths";
import { filterCash, type CashView } from "./types";

const paid = { applied: 40.5, pending: 0, lastDay: "2026-12-28", dueDay: null, overdue: 0, adminApplied: 0.5 };
const partial = { ...paid, applied: 0.5, pending: 20, dueDay: "2027-02-15" };
const data = {
  today: "2026-12-28",
  group: { cycleYear: 2027 },
  months: Array.from({ length: 12 }, (_, i) => ({ period: "2027-" + String(i + 1).padStart(2, "0") })),
  members: [
    { name: "Pérez - Ana", state: "due", periods: { "2027-01": paid, "2027-02": partial } },
    { name: "Díaz - Luis", state: "clear", periods: {} },
  ],
} as unknown as CashView;

it("mantiene la consulta dentro del ciclo del grupo", () => {
  expect(cashMonth(data)?.period).toBe("2027-01");
  expect(cashMonth(data, "2027-02")?.period).toBe("2027-02");
  expect(cashMonth({ ...data, today: "2027-04-01" })?.period).toBe("2027-04");
  expect(cashMonth({ ...data, today: "2028-01-01" })?.period).toBe("2027-12");
  expect(cashMonth(data, "cycle")).toBeUndefined();
  expect(cashMonth({ ...data, months: undefined })).toBeUndefined();
});

it("separa pagos completos, administración adelantada y socios sin cargos", () => {
  expect(filterCash(cashRows(data, "complete", "2027-01"), "perez", "all")).toEqual([data.members[0]]);
  expect(cashRows(data, "pending", "2027-01")).toEqual([]);
  expect(cashRows(data, "complete", "2027-02")).toEqual([]);
  expect(cashRows(data, "pending", "2027-02")).toEqual([data.members[0]]);
  expect(cashRows(data, "clear")).toEqual([data.members[1]]);
  expect(periodDetail(paid)).toContain("28 dic 2026");
  expect(periodDetail(partial)).toContain("Administración pagada");
  expect(periodDetail()).toContain("Sin cargos");
});
