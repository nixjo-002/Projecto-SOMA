import { expect, it } from "vitest";
import { filterMovements, movementPosition, movementRows, type Category } from "./cashMovements";
const day = "2026-03-10";
const rows = movementRows({
  year: 2026, balance: 10.1,
  entries: [
    { id: "a", day, kind: "payment", title: "Pago de Pérez - Ana", amount: 20.1, balanceAfter: 20.1 },
    { id: "b", day, kind: "soma_fines", title: "Fondo SOMA", detail: "Multa de Pérez - Ana", amount: -1, balanceAfter: 19.1 },
    { id: "c", day: "2026-03-11", kind: "loan", title: "Préstamo a Ríos - Pedro", amount: -9, balanceAfter: 10.1 },
  ],
  reversals: [{ id: "v", day, time: "12:00", reason: "Duplicado", actor: "Admin", total: 20,
    people: [{ name: "Pérez - Ana", amount: 20 }] }],
});
const query = (type: Category, name = "", from = "", to = "") => filterMovements(rows, type, name, from, to);
it("no descuenta nuevamente los pagos anulados", () => {
  expect(query("Todos")).toMatchObject({ income: 20.1, outflow: 10 });
  expect(query("Todos").visible.map(r => r.id)).toEqual(["c", "b", "a", "audit:v"]);
  expect(query("Anulaciones")).toMatchObject({ income: 0, outflow: 0, visible: [{ id: "audit:v" }] });
});
it("combina período inclusivo, nombres sin tildes y tipo de movimiento", () => {
  expect(query("Todos", "ana PEREZ", day, day).visible).toHaveLength(3);
  expect(query("Préstamos", "rios").visible.map(r => r.id)).toEqual(["c"]);
  expect(query("Salidas", "", day, day).outflow).toBe(1);
  expect(query("Ingresos", "", "2026-03-11").visible).toHaveLength(0);
});

it("conserva la selección por identidad después de agregar o anular un pago", () => {
  const before = query("Ingresos", "ana", day, day);
  expect(movementPosition(before.visible, "a")).toEqual({ index: 0, missing: false });
  expect(movementPosition(rows, "a")).toEqual({ index: 2, missing: false });
  expect(movementPosition(rows.filter(row => row.id !== "a"), "a")).toEqual({ index: -1, missing: true });
  expect(movementPosition([], "")).toEqual({ index: -1, missing: false });
});
