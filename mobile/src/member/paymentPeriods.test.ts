import { expect, it } from "vitest";
import { duesForPeriod, paymentsForPeriod } from "./paymentPeriods";

const line = { id: "1", label: "Cuota", concept: "fee", color: "green", amount: 10, fine: 2, partial: true, period: "2027-01" };
const other = { ...line, id: "2", period: "2027-02", amount: 20, fine: 0 };

it("filtra por el mes cubierto aunque el pago se haya adelantado y conserva el total original", () => {
  const group = { key: "p", day: "2026-12-12", period: line.period, total: 32, lines: [line, other] };
  expect(paymentsForPeriod([group], line.period)).toMatchObject([{ total: 12, receiptTotal: 32, lines: [line] }]);
  expect(paymentsForPeriod([group], "2026-12")).toEqual([]);
  expect(paymentsForPeriod([group])[0].total).toBe(32);
});

it("filtra atrasos de varios meses y cuenta solo una vez las multas incluidas", () => {
  const due = { dueDay: "2027-01-12", pendingBase: 10, daysOverdue: 20, status: "overdue" };
  const group = { key: "late", overdue: true, dueDay: null, total: 32, composition: [],
    lines: [{ ...line, ...due, amount: 12 }, { ...other, ...due, pendingBase: 20 }] };
  expect(duesForPeriod([group], line.period)[0].total).toBe(12);
  expect(duesForPeriod([group], other.period)[0].total).toBe(20);
  expect(duesForPeriod([group], "2027-03")).toEqual([]);
  expect(duesForPeriod([group])[0].total).toBe(32);
});
