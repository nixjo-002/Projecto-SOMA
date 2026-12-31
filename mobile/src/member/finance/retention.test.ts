import { expect, it } from "vitest";
import { financeRetention } from "./retention";
import type { MyFinance } from "./types";

const account = { obligations: [], linked_groups: [], plans: null } as unknown as MyFinance;
const rows = (length: number) => Array.from({ length }, () => ({}));

it("permite reutilizar las tres vistas de una cuenta pequeña", () => {
  expect(financeRetention(account)).toEqual({ summary: true, movements: true, plans: true });
});

it("limita el historial oculto sumando banco y efectivo, también con grupos", () => {
  const mixed = {
    ...account,
    statement_view: { days: [{ rows: rows(30) }] },
    cash_view: { statement: { days: [{ rows: rows(11) }] } },
  } as MyFinance;
  expect(financeRetention(mixed).movements).toBe(false);
  const grouped = { ...mixed, account_view: { days: [{ items: rows(20) }, { items: rows(10) }] } } as MyFinance;
  expect(financeRetention(grouped).movements).toBe(false);
  expect(financeRetention({ ...grouped, cash_view: null }).movements).toBe(true);
});

it("libera agendas grandes sin descartar movimientos cortos", () => {
  const data = { ...account, plans: rows(11), obligations: rows(10), linked_groups: rows(12) } as MyFinance;
  expect(financeRetention(data)).toEqual({ summary: false, plans: false, movements: true });
});
