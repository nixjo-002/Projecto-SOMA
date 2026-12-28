import { expect, it } from "vitest";
import { loanArrears, loanTotals, repaymentOptions } from "./loanOptions";
import type { MemberLoan } from "./loanOptions";
const loan: MemberLoan = {
  id: "a",
  original: 600,
  rate: 5,
  term: 4,
  status: "active",
  capitalPaid: 300,
  capitalTotal: 600,
  capitalLeft: 300,
  interestPaid: 60,
  interestLeft: 60,
  interestTotal: 120,
  installmentsLeft: 2,
  remaining: 360,
  progress: 50,
  overdueInstallments: 0,
  installments: [9, 10, 11, 12].map((m, i) => ({
    period: "2027-" + String(m).padStart(2, "0"),
    label: "",
    dueDay: "",
    capital: 150,
    interest: 30,
    total: 180,
    pending: i < 2 ? 0 : 180,
    status: i < 2 ? "paid" : "pending",
  })),
};
const earlier = {
  ...loan,
  installments: loan.installments.map((r, i) => ({
    ...r,
    period: "2027-0" + (i + 3),
  })),
};
it("conserva lo pagado y el mes en curso", () => {
  expect(loanTotals([loan])).toMatchObject({
    paid: 60,
    future: 60,
    projected: 120,
    balance: 360,
  });
  expect(repaymentOptions(loan, [loan], "2027-11-01", 2027)).toMatchObject({
    payoff: 330,
    waived: 30,
    retained: 30,
    extensions: [],
  });
});
it("reparte únicamente el capital pendiente y reconcilia centavos", () => {
  const plans = repaymentOptions(
    earlier,
    [earlier],
    "2027-05-02",
    2027,
  )!.extensions;
  expect(plans.at(-1)?.rows.at(-1)?.period).toBe("2027-12");
  for (const p of plans) {
    expect(p.rows.reduce((s, r) => s + Math.round(100 * r.capital), 0)).toBe(
      30000,
    );
    expect(p.total).toBe(360 + p.extra);
  }
});
it("no solapa préstamos ni cotiza abonos parciales", () => {
  expect(
    repaymentOptions(
      earlier,
      [earlier, { ...loan, id: "b" }],
      "2027-05-01",
      2027,
    )
      ?.extensions.at(-1)
      ?.rows.at(-1)?.period,
  ).toBe("2027-08");
  expect(
    repaymentOptions({ ...loan, capitalLeft: 291 }, [loan], "2027-11-01", 2027),
  ).toBeNull();
});
it("separa la multa del total vencido sin duplicarla", () => {
  const row = {
    ...loan.installments[0],
    status: "overdue",
    pending: 159,
    fine: 39,
    daysOverdue: 30,
    growth: 1,
  };
  const sample = { ...loan, installments: [row, ...loan.installments] };
  expect(loanArrears([sample])).toMatchObject({
    count: 1,
    due: 159,
    base: 120,
    fine: 39,
    growth: 1,
    days: 30,
  });
  expect(loanArrears([loan]).count).toBe(0);
  expect(
    loanArrears([{ ...loan, installments: [{ ...row, fine: undefined }] }])
      .known,
  ).toBe(false);
});
