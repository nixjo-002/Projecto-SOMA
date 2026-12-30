import { expect, it } from "vitest";
import { movementList, filterMovements, orderTransfers, reconciliation } from "./collections";
import type { Entry, CollectionMonth, Transfer } from "./services";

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
it("prioriza diferencias sin alterar la lista original ni mezclar entregas del mismo grupo", () => {
  expect(orderTransfers(month, true).map((t) => t.id)).toEqual(["2"]);
  expect(orderTransfers(month, false).map((t) => t.id)).toEqual(["2", "1"]);
  expect(month.transfers[0]).toBe(row);
  expect(reconciliation.amount).toContain("importe");
});
const payment: Entry = {
  id: "1",
  service: "business",
  target: "u",
  plan: "web",
  action: "payment",
  recordedOn: "2026-12-22",
  ends: "2027-01-22",
  accessUntil: "2027-01-25",
  reference: "AB99",
  units: 2,
  cents: 325,
  discount: 50,
};
const mixed = { ...month, payments: ["1"], individual: 650, total: 850 };
const data = { users: [], groups: [], events: [payment], plans: [] };
it("separa identificadores iguales y contabiliza el importe neto una sola vez por unidad", () => {
  const rows = movementList(data, mixed);
  expect(rows.map((x) => x.key)).toEqual(["p/1", "g/2", "g/1"]);
  expect(rows.reduce((sum, x) => sum + x.cents, 0)).toBe(mixed.total);
  expect(rows[0]).toMatchObject({ hasClient: false, day: payment.recordedOn, cents: 650 });
  expect(rows[0].search).toContain("AB99");
  expect(rows[1].day).toBe(row.day);
});
it("las diferencias son parte del total de grupos y no se mezclan con el plan", () => {
  const rows = movementList(data, mixed);
  expect(filterMovements(rows, "issues").map((x) => x.key)).toEqual(["g/2"]);
  expect(filterMovements(rows, "group").length).toBe(2);
  expect(filterMovements(rows, "plan/web").map((x) => x.key)).toEqual(["p/1"]);
  expect(filterMovements(rows, "all")).toEqual(rows);
});
it("omite cortesías, eventos de grupo y pagos de otros meses fuera de la selección", () => {
  const events: Entry[] = [
    payment,
    { ...payment, id: "2", action: "courtesy" },
    { ...payment, id: "3", service: "group" },
  ];
  expect(movementList({ ...data, events }, { ...month, payments: ["2", "3"], transfers: [] })).toEqual([]);
});
