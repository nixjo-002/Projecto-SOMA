import { it, expect } from "vitest";
import { appendWithdrawals, withdrawalPage, type Withdrawal, available, canDeposit, depositWindow, total, matches } from "./capital";
it("limita la entrega a lo pendiente y libre, incluso con una entrega parcial", () => {
  expect(available({ freeNow: 12.05, remaining: 3.25 })).toBe(3.25);
  expect(available({ freeNow: 1.05, remaining: 3.25 })).toBe(1.05);
  expect(available({ freeNow: 20, remaining: null })).toBe(0);
  expect(available({ freeNow: -2, remaining: 10 })).toBe(0);
});
it("usa el ciclo del grupo y admite registros históricos hasta el último mes", () => {
  expect(depositWindow(2027, 10, "2026-12-29").open).toBe(false);
  expect(depositWindow(2028, 2, "2028-03-10")).toEqual({ open: true, min: "2028-01-01", max: "2028-02-29" });
  expect(depositWindow(2027, 10, "2027-03-02").max).toBe("2027-03-02");
});
it("conserva centavos y saldos negativos por bolsa", () => {
  const balance = { free: 0.1, lent: 1, earned: 0.01, capitalReturned: 0, funded: 1, contributed: 1.09 };
  expect(
    total({ fee: balance, extra: { ...balance, free: 0.2 }, agasajo: { ...balance, free: -0.01 } }, "free"),
  ).toBe(0.29);
});
it("mantiene visible el historial de socios sin permitirles depositar si están liquidados", () => {
  expect(matches("Pérez - José", "jose per")).toBe(true);
  expect(canDeposit({ status: "active" })).toBe(true);
  for (const status of [null, "settled", "suspended"]) expect(canDeposit({ status })).toBe(false);
});

it("separa los retiros en curso de los anteriores y detecta páginas repetidas", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ id: String(i), status: "pending" } as Withdrawal));
  const first = withdrawalPage(rows);
  expect(first.open).toBe("?after=199&bucket=open&only=open");
  expect(first.closed).toBe("?only=closed");
  expect(() => appendWithdrawals(first, "open", rows)).toThrow("cambiaron");
  const next = appendWithdrawals(first, "closed", [{ id: "200", status: "delivered" } as Withdrawal]);
  expect(next.pending).toBe(first.pending);
  expect(next.history).toHaveLength(1);
  expect(next.closed).toBeUndefined();
  expect(next.open).toBe(first.open);
  const last = appendWithdrawals(next, "open", []);
  expect(last.open).toBeUndefined();
  expect(last.history).toBe(next.history);
  expect(() => appendWithdrawals(first, "closed", [{ id: "x", status: "approved" } as Withdrawal])).toThrow("cambiaron");
});

it("continúa desde el último retiro cerrado cuando el resumen mezcla estados", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ id: String(i), status: i < 20 ? "approved" : "delivered" } as Withdrawal));
  const first = withdrawalPage(rows);
  expect(first.open).toBeUndefined();
  expect(first.closed).toBe("?after=199&bucket=closed&only=closed");
  expect(withdrawalPage(rows.slice(1)).closed).toBeUndefined();
});
