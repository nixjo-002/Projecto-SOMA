import { expect, it } from "vitest";
import { ALL_MOVES, sameEntry, manualEntries, monthlyRows, rowKey, statement } from "./statement";
import type { MyFinance } from "./types";

const day = "2026-12-20";
const row = { id: "1", kind: "expense", flow: "expense", categoryKey: "food", amount: 3 };
const dashboard = (data: object) => data as MyFinance;
const expense = { filter: "expense", category: "food" } as const;

it("conserva el orden y un único cierre aunque haya 300 operaciones en un día", () => {
  const rows = Array.from({ length: 300 }, (_, i) => ({ ...row, id: String(i) }));
  const data = dashboard({ statement_view: { days: [{ day, closing: 50, rows }] } });
  const list = statement(data, "bank", ALL_MOVES).rows;
  expect(list.map(r => r.item)).toEqual(rows);
  expect(list.filter(r => r.first)).toEqual([list[0]]);
  expect(list.filter(r => r.last)).toEqual([list[299]]);
  expect(list[0].closing).toBe(50);
  expect(new Set(list.map(rowKey)).size).toBe(300);
});

it("separa grupos de movimientos personales y respeta el saldo tras filtrar", () => {
  const group = { id: "1", type: "group", fines: [{ amount: 1 }] };
  const data = dashboard({ account_view: { days: [{ day, closing: 75, items: [{ ...row, type: "personal" }, group] }] } });
  const list = statement(data, "bank", { filter: "groups", category: null }).rows;
  expect(list).toMatchObject([{ first: true, last: true, closing: 75, item: group }]);
  expect(new Set(statement(data, "bank", ALL_MOVES).rows.map(rowKey)).size).toBe(2);
});

it("combina cuentas solo para los flujos y limpia la categoría eliminada", () => {
  const cash = { ...row, id: "2", account: "cash", categoryKey: "other" };
  const data = dashboard({
    cash_view: { statement: { days: [{ day, closing: 15, rows: [cash] }] } },
    flows_view: { expense: { categories: [{ key: "food" }] }, days: [{ day, rows: [row, cash] }] },
  });
  expect(statement(data, "cash", ALL_MOVES).rows).toMatchObject([{ account: "cash", closing: 15, item: cash }]);
  expect(statement(data, "cash", expense).rows).toMatchObject([{ closing: null, item: row }]);
  const updated = statement(data, "bank", { filter: "expense", category: "deleted" });
  expect(updated.moves.category).toBeNull();
  expect(updated.rows).toHaveLength(2);
});

it("mantiene los intereses diarios y respeta el permiso del fondo", () => {
  const data = dashboard({
    profile: { can_view_soma_fund: false },
    overview_view: { interest: { months: [{ month: "2026-12", total: 3, days: [{ on: day }, { on: "2026-12-19" }] }] } },
    soma_fund_view: { count: 1, months: [{ month: "2026-12", rows: [{ id: "fine" }] }] },
  });
  expect(monthlyRows(data, "interest").map(rowKey)).toEqual(["interest/" + day, "interest/2026-12-19"]);
  expect(monthlyRows(data, "somaFund")).toEqual([]);
  expect(monthlyRows({ ...data, profile: { ...data.profile, can_view_soma_fund: true } }, "somaFund").map(rowKey)).toEqual(["fund/fine"]);
});

it("evita abrir una anulación sin fecha o sin permiso", () => {
  const data = dashboard({ transactions: [
    { id: "a", can_void: true, occurred_on: day },
    { id: "b", can_void: false, occurred_on: day },
    { id: "c", can_void: true },
  ] });
  expect([...manualEntries(data.transactions).keys()]).toEqual(["a"]);
});

it("solo cambia la fila editada y el cierre visible entre 300 movimientos", () => {
  const list = (amount: number) => statement(dashboard({ statement_view: { days: [{
    day, closing: 100 - amount, rows: Array.from({ length: 300 }, (_, i) =>
      ({ ...row, id: String(i), amount: i === 150 ? amount : 3 })),
  }] } }), "bank", ALL_MOVES).rows;
  const before = list(3);
  expect(list(5).filter((next, i) => !sameEntry(before[i], next)).map(e => e.item.id)).toEqual(["0", "150"]);
});

it("actualiza una multa y el saldo de grupo aunque el pago no cambie", () => {
  const entry = (amount: number, balanceAfter: number) => statement(dashboard({ account_view: { days: [{
    day, closing: 75, items: [{ type: "group", id: "p", balanceAfter, fines: [{ id: "f", amount }] }],
  }] } }), "bank", ALL_MOVES).rows[0];
  expect(sameEntry(entry(1, 74), entry(1, 74))).toBe(true);
  expect(sameEntry(entry(1, 74), entry(2, 74))).toBe(false);
  expect(sameEntry(entry(1, 74), entry(1, 73))).toBe(false);
});

it("muestra los retiros con su origen sin mezclar multas en el subtotal mensual", () => {
  const data = dashboard({
    profile: { can_view_soma_fund: true },
    soma_fund_view: { months: [
      { month: "2027-01", total: 4.7, rows: [
        { id: "bank:b", group: "Grupo 2027", amount: -0.1, balanceAfter: 6.7 },
        { id: "fine", amount: 5 },
        { id: "bank:a", group: "Grupo 2026", amount: -0.2, balanceAfter: 1.8 },
      ] },
      { month: "2026-12", total: 2, rows: [{ id: "older", amount: 2 }] },
    ] },
  });
  expect(monthlyRows(data, "somaFund", true)).toMatchObject([
    { first: true, last: false, total: -0.3, item: { group: "Grupo 2027", balanceAfter: 6.7 } },
    { first: false, last: true, total: -0.3, item: { group: "Grupo 2026" } },
  ]);
  expect(monthlyRows(data, "somaFund")).toHaveLength(4);
  expect(monthlyRows({ ...data, profile: { first_name: "" } }, "somaFund", true)).toEqual([]);
});
