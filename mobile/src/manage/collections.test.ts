import { expect, it } from "vitest";
import { orderTransfers, reconciliation } from "./collections";
import type { CollectionMonth, Transfer } from "./services";

it("prioriza diferencias sin alterar la lista original ni mezclar entregas del mismo grupo", () => {
  const row: Transfer = {
    id: "1",
    day: "2026-12-21",
    groupId: "g",
    period: "2026-11",
    name: "Vera - Ana",
    paid: 75,
    cents: 100,
    coveredSavings: 25,
    coveredFund: 0,
    outstanding: 0,
    reconciliation: "matched",
  };
  const month: CollectionMonth = {
    month: "2026-12",
    groups: 200,
    total: 200,
    individual: 0,
    matched: 100,
    flagged: 100,
    amounts: {},
    payments: [],
    transfers: [row, { ...row, id: "2", reconciliation: "amount" }],
  };
  expect(orderTransfers(month, true).map((t) => t.id)).toEqual(["2"]);
  expect(orderTransfers(month, false).map((t) => t.id)).toEqual(["2", "1"]);
  expect(month.transfers[0]).toBe(row);
  expect(reconciliation.amount).toContain("importe");
});
