import { expect, it } from "vitest";
import { balanceRows, selection, type Charge, type Plan } from "./cycle";
const line: Charge = {
  id: "1",
  member: "a",
  name: "Pérez - Raúl",
  label: "Ahorro",
  period: "2026-01",
  due: "2026-01-15",
  paid: 1000,
  pending: 200,
  fine: 50,
  finePaid: 20,
  gift: false,
  settled: false,
};
it("incluye agasajo durante su plazo y una sola vez en el año", () => {
  const data = {
    year: 2026,
    today: "2026-03-01",
    lines: [line, { ...line, id: "2", gift: true, due: "2026-04-12" }],
  };
  expect(balanceRows(data, "2026-01", "raul perez")[0]).toMatchObject({ paid: 2040, pending: 500 });
  expect(balanceRows(data, "2026-04", "")[0].paid).toBe(1020);
  expect(balanceRows(data, "2026-05", "")).toHaveLength(0);
  expect(balanceRows(data, "", "")[0].pending).toBe(500);
});
it("el cambio en bloque conserva las excepciones y no altera socios fuera del filtro", () => {
  const plan: Plan = {
    members: { a: [], b: ["fee"], c: [] },
    feeMonths: [0],
    adminFeeMonths: [1],
    agasajo: false,
  };
  const a = { id: "a", name: "A", isSoma: false, inactive: false, allowed: ["adminFee" as const] };
  expect(
    selection(
      plan,
      [a, { ...a, id: "c", allowed: [], isSoma: true }, { ...a, id: "d", inactive: true }],
      "adminFee",
      true,
    ).members,
  ).toEqual({ a: ["adminFee"], b: ["fee"], c: [] });
  expect(plan.members.a).toEqual([]);
});
