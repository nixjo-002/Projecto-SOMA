import { it, expect } from "vitest";
import { fullAmounts, withdrawal } from "./fundWithdrawal";
import { monthlyRows } from "./statement";
import type { MyFinance } from "./types";

const sources = [{ id: "a", name: "2026", available: 150 }, { id: "b", name: "2027", available: 80 }];

it("precarga todo y calcula solo los montos elegidos", () => {
  const all = fullAmounts(sources);
  expect(all).toEqual({ a: "150.00", b: "80.00" });
  expect(withdrawal(sources, all, 230)).toMatchObject({ total: 230, valid: true });
  expect(withdrawal(sources, { ...all, a: "50" }, 230).total).toBe(130);
  expect(withdrawal(sources, { a: "0", b: "0,10" }, 230)).toMatchObject({
    total: 0.1, valid: true, parts: [{ groupId: "b", amount: 0.1 }],
  });
  expect(withdrawal(sources, { a: "0.1", b: "0.20" }, 230).total).toBe(0.3);
});

it("bloquea importes inválidos, saldos insuficientes y retiros vacíos", () => {
  for (const a of ["", "0", "-2", "0.001", "150.01"]) {
    expect(withdrawal(sources, { a, b: "0" }, 230).valid).toBe(false);
  }
  expect(withdrawal(sources, fullAmounts(sources), 220).valid).toBe(false);
});

it("cuenta un solo retiro, con el saldo final y cada importe de origen", () => {
  const rows = [
    { id: "bank:t:b", amount: -80, balanceAfter: 100, group: "2027" },
    { id: "bank:t:a", amount: -50, balanceAfter: 180, group: "2026" },
  ];
  const data = { profile: { can_view_soma_fund: true }, soma_fund_view: { months: [{ rows }] } } as MyFinance;
  expect(monthlyRows(data, "somaFund", true)).toMatchObject([{ total: -130,
    item: { id: "bank:t", amount: -130, balanceAfter: 100, parts: [
      { group: "2027", amount: -80 }, { group: "2026", amount: -50 },
    ] } }]);
  expect(rows[0].amount).toBe(-80);
});
