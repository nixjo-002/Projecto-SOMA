import { expect, it } from "vitest";
import { groupDebts, reportMonth, range, summarize, type Report } from "./reports";
const report: Report = {
  year: 2027,
  today: "2026-12-29",
  physical: 20,
  capital: 19,
  books: false,
  loans: false,
  after: 0,
  months: Array.from({ length: 12 }, (_, i) => ({
    month: "2027-" + String(i + 1).padStart(2, "0"),
    income: 0,
    outflow: 0,
    opening: 20,
    closing: 20,
    lent: 0,
    transferred: 0,
  })),
  coverage: [
    { period: "2027-01", type: "adminFee", billed: "2", paid: "1.5" },
    { period: "2027-01", type: "fee", billed: "20", paid: "20" },
  ],
  destinations: {
    toFund: true,
    fines: [{ day: "2027-02-01", amount: "0.25", concept: "fee", via: "payment", member: null }],
    administration: {
      automatic: true,
      since: "2027-01",
      recipient: null,
      unsettled: [],
      receipts: [{ period: "2027-01", day: "2026-12-15", amount: "1.5", via: "payment" }],
      payouts: [],
    },
  },
};
it("un anticipo cubre el cargo de enero sin generar otra entrada", () => {
  const jan = summarize(report, "2027-01");
  expect(jan).toMatchObject({ income: 0, opening: 20, closing: 20, paid: 2150, billed: 2200, penalty: 0 });
  expect(jan.admin?.receipts[0].day).toBe("2026-12-15");
  expect(summarize(report, "2027-02").penalty).toBe(25);
  expect(summarize(report, "2027").penalty).toBe(25);
  expect(summarize({ ...report, destinations: undefined }, "2027").penalty).toBe(0);
});
it("respeta el ciclo y los años bisiestos", () => {
  expect(range("2028-02").to).toBe("2028-02-29");
  expect(reportMonth("2026-12-29", 2027)).toBe(0);
  expect(reportMonth("2028-01-01", 2027)).toBe(11);
});
it("no mezcla egresos sin dueño o de homónimos ni suma gastos definitivos", () => {
  const r = {
    id: "a",
    owner: "id",
    name: "Nombre",
    recoverable: true,
    amount: 10.15,
    paid: 5.1,
    description: "Rifa",
    day: "2027-01-01",
    out: true,
    savings: [],
  };
  const result = groupDebts([
    r,
    { ...r, id: "b" },
    { ...r, id: "c", owner: "otro" },
    { ...r, id: "d", owner: null },
    { ...r, id: "e", owner: null },
    { ...r, id: "f", recoverable: false },
  ]);
  expect(result.map((g) => g.total)).toEqual([1010, 505, 505, 505]);
});
