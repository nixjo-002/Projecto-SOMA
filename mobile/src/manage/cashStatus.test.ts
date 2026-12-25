import { expect, it } from "vitest";
import { cashStatus } from "./cashStatus";

const totals = {
  members: 36,
  clearMembers: 0,
  openTotal: 8844,
  overdueMembers: 0,
  overdueTotal: 0,
  overdueFines: 0,
};

it("distingue cuotas futuras de saldos liquidados", () => {
  expect(cashStatus(totals)).toBe("current");
  expect(cashStatus({ ...totals, clearMembers: 36 })).toBe("current");
  expect(cashStatus({ ...totals, openTotal: 0, clearMembers: 36 })).toBe("clear");
});
it("no celebra un grupo vacío ni una deuda vencida", () => {
  expect(cashStatus({ ...totals, members: 0, openTotal: 0 })).toBe("empty");
  expect(cashStatus({ ...totals, overdueMembers: 1, overdueTotal: 20 })).toBe("overdue");
});
