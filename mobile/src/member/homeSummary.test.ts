import { expect, it } from "vitest";
import { homeSummary } from "./homeSummary";

const today = "2026-12-19";
const next = { dueDay: "2027-01-12", total: 20.5, count: 2 };
const view = { today, due: { overdueTotal: 0, next }, closeout: null };

it("da prioridad al atraso sin sumarle los próximos pagos", () => {
  expect(homeSummary({ ...view, due: { overdueTotal: 12.3, next } })).toMatchObject({ amount: 12.3, overdue: true });
});
it("distingue hoy de un vencimiento en otro ciclo", () => {
  expect(homeSummary(view).label).toContain("12 de enero de 2027");
  expect(homeSummary({ ...view, today: next.dueDay }).label).toBe("Vence hoy");
});
it("distingue un cierre de un grupo sin pagos pendientes", () => {
  const clear = { ...view, due: { overdueTotal: 0, next: null } };
  expect(homeSummary(clear).label).toBe("Sin pagos pendientes");
  expect(homeSummary({ ...clear, closeout: { remaining: 100 } }).label).toBe("Ciclo cerrado");
});

it("usa el pendiente de enero sin adelantar o duplicar valores en febrero", () => {
  const january = { period: "2027-01", total: 40.5, pending: 30.5 };
  expect(homeSummary({ ...view, january }).amount).toBe(30.5);
  expect(homeSummary({ ...view, january, today: "2027-02-01" }).amount).toBe(next.total);
  expect(homeSummary({ ...view, january, due: { overdueTotal: 2, next } }).amount).toBe(2);
});
