import { it, expect } from "vitest";
import { installments, portfolioSearch, type Line } from "./portfolio";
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

it("muestra el mismo detalle desde Cartera y desde el calendario ya agrupado", () => {
  const lines = [
    { ...base, id: "otro", loan: "b" },
    { ...base, id: "junio", period: "2026-06", due: "2026-06-15" },
    base,
    { ...base, id: "sin-contrato", loan: undefined },
    { ...base, id: "interes", type: "loan_interest", paid: 2, pending: 3,
      fine: { paid: 0.1, pending: 0.3, days: 1, steps: [], registered: true } },
  ];
  const detail = installments(lines.filter(line => line.loan === "a"));
  expect(detail).toEqual(installments(lines).filter(row => row.loan === "a"));
  expect(detail.map(row => [row.period, row.pending, row.paid])).toEqual([
    ["2026-05", 93.3, 12.1],
    ["2026-06", 90, 10],
  ]);
});

it("indexa solo al buscar, conserva coincidencias y no mezcla revisiones", () => {
  let reads = 0;
  const entries = Array.from({ length: 2000 }, (_, i) => ({
    get name() { reads++; return i % 2 ? "Mora - José" : "Vera - Ana"; },
  }));
  const find = portfolioSearch(entries);
  expect(find("")).toBe(entries);
  expect(reads).toBe(0);
  expect(find("jose")).toHaveLength(1000);
  expect(find("MÓRA - J")[0]).toBe(entries[1]);
  expect(find("Ana Vera")).toHaveLength(0);
  expect(reads).toBe(entries.length);
  expect(portfolioSearch([{ name: "Paz" }])("jose")).toEqual([]);
});
