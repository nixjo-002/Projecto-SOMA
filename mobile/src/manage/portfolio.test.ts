import { it, expect } from "vitest";
import { installments, type Line } from "./portfolio";
const base: Line = {
  id: "c",
  member: "m",
  name: "Vera - Ana",
  loan: "a",
  period: "2026-05",
  due: "2026-05-15",
  type: "loan_capital",
  paid: 10,
  pending: 90,
  waived: false,
};
it("agrupa una cuota por préstamo y día con las multas pendientes y cobradas", () => {
  const rows = installments([
    base,
    {
      ...base,
      id: "i",
      type: "loan_interest",
      paid: 2,
      pending: 3,
      fine: { pending: 0.3, paid: 0.1, days: 1, steps: [], registered: false },
    },
    { ...base, id: "b", loan: "b" },
  ]);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ pending: 93.3, paid: 12.1 });
  expect(rows.filter((r) => r.period === "2026-06")).toHaveLength(0);
});
it("no mezcla fechas ni socios y conserva cuotas sin contrato identificado", () => {
  expect(
    installments([base, { ...base, due: "2026-05-16" }, { ...base, member: "z" }, { ...base, loan: undefined }]),
  ).toHaveLength(4);
});
