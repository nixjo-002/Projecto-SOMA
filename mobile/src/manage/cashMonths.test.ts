import { expect, it } from "vitest";
import { cashMonth, cashRows, createCashNameOrder, periodDetail } from "./cashMonths";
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
  expect(cashRows(data, "unpaid", "2027-01")).toEqual([]);
  expect(cashRows(data, "complete", "2027-02")).toEqual([]);
  expect(cashRows(data, "partial", "2027-02")).toEqual([data.members[0]]);
  expect(cashRows(data, "clear")).toEqual([data.members[1]]);
  expect(periodDetail(paid)).toContain("28 dic 2026");
  expect(periodDetail(partial)).toContain("Solo administración");
  expect(periodDetail()).toContain("Sin cargos");
});

it("distingue abono de cuota, saldo vencido y ausencia de pagos", () => {
  const early = { ...partial, applied: 10, adminApplied: 0, pending: 30.5, total: 40.5, dueDay: "2027-01-15" };
  const view = { ...data, members: [
    { ...data.members[0], periods: { "2027-01": early } },
    { ...data.members[1], periods: { "2027-01": { ...early, applied: 0, lastDay: null, pending: 40.5 } } },
  ] };
  expect(cashRows(view, "partial", "2027-01")).toEqual([view.members[0]]);
  expect(cashRows(view, "unpaid", "2027-01")).toEqual([view.members[1]]);
  expect(periodDetail(early)).toContain("Pago parcial · $10.00 de $40.50");
  expect(periodDetail(early)).toContain("Vence el 15 ene");
  expect(periodDetail(early)).not.toContain("Vencido");
  expect(periodDetail({ ...early, overdue: 10.5 })).toContain("Vencido $10.50");
});

it("resume cada estado en una línea sin mostrar todo el historial", async () => {
  const { rowStatus } = await import("./cashMonths");
  expect(rowStatus()).toBe("Sin cargos");
  expect(rowStatus(paid)).toBe("Mes cubierto");
  expect(rowStatus(partial)).toBe("Gestión · $0.50");
  expect(rowStatus({ ...partial, applied: 0 })).toBe("Sin pago");
  expect(rowStatus({ ...partial, applied: 10 })).toBe("Abono · $10.00");
  expect(rowStatus({ ...partial, overdue: 5 })).toBe("Parcial · En mora");
});

it("ordena por estado y luego por apellido en español sin modificar el listado original", () => {
  const row = data.members[0];
  const members = ["Ochoa", "Ñúñez", "Núñez", "Álvarez"].map(name => ({ ...row, name }));
  members.push({ ...row, name: "Zamora", periods: { "2027-01": { ...partial, overdue: 10 } } });
  const group = { ...data, members };
  for (const period of ["2027-01", "2027-02", "2027-01"]) {
    const names = cashRows(group, "all", period).map(member => member.name);
    const sorted = ["Álvarez", "Núñez", "Ñúñez", "Ochoa"];
    expect(names).toEqual(period === "2027-01" ? ["Zamora", ...sorted] : [...sorted, "Zamora"]);
  }
  expect(members[0].name).toBe("Ochoa");
});

it("reutiliza solo el orden de nombres y actualiza pagos, altas, bajas y cambios de nombre", () => {
  const order = createCashNameOrder();
  const period = "2027-01";
  const ana = data.members[0];
  const luis = { ...data.members[1], periods: { [period]: paid } };
  const first = order([ana, luis]);
  const updated = { ...ana, periods: { [period]: partial } };
  const view = { ...data, members: [luis, updated] };
  expect(order(view.members)).toBe(first);
  expect(cashRows(view, "all", period, order)).toEqual([updated, luis]);
  expect(cashRows(view, "complete", period, order)).toEqual([luis]);
  const renamed = { ...ana, name: "Álvarez - Ana" };
  expect(cashRows({ ...data, members: [luis, renamed] }, "all", period, order)).toEqual([renamed, luis]);
  expect(order([ana, luis, renamed]).size).toBe(3);
  expect(order([luis]).size).toBe(1);
});
