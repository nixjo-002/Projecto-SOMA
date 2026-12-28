// Copia de mobile/src/business/cashRange.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import type { Book } from "./cash";
import { cashFlow, cashRange } from "./cashRange";

const book: Book = {
  today: "2027-01-06",
  balance: 620,
  entries: [],
  bills: [],
  days: [
    { day: "2026-12-27", incoming: 0, outgoing: 100, movements: { expense: -100 } },
    { day: "2026-12-28", incoming: 500, outgoing: 0, movements: { collection: 500 } },
    { day: "2026-12-31", incoming: 100, outgoing: 60, movements: { deposit: 100, purchase: -60 } },
    { day: "2027-01-03", incoming: 200, outgoing: 30, movements: { collection: 200, refund: -30 } },
    { day: "2027-01-04", incoming: 10, outgoing: 0, movements: { collection: 10 } },
  ],
};
it("suma de lunes a domingo aunque cambie el año y conserva el saldo anterior", () => {
  const { range, totals, rows } = cashFlow(book, { period: "week", anchor: "2027-01-01" });
  expect(range).toMatchObject({
    start: "2026-12-28",
    end: "2027-01-03",
    next: "2027-01-04",
    previous: "2026-12-21",
  });
  expect(totals).toEqual({
    opening: -100,
    incoming: 800,
    outgoing: 90,
    change: 710,
    closing: 610,
    movements: { collection: 700, deposit: 100, purchase: -60, refund: -30 },
  });
  expect(rows.map((r) => r.anchor)).toEqual(["2027-01-03", "2026-12-31", "2026-12-28"]);
});
it("limita los períodos en curso a hoy y excluye proyecciones", () => {
  for (const period of ["day", "week", "month", "year"] as const) {
    const { range, totals } = cashFlow(
      { ...book, days: [...book.days, { day: "2027-01-07", incoming: 800, outgoing: 0 }] },
      { period, anchor: book.today },
    );
    expect(range.end).toBe(book.today);
    expect(range.next).toBeUndefined();
    expect(totals.closing).toBe(book.balance);
  }
});
it("mantiene el saldo en días y meses vacíos", () => {
  const next = { ...book, today: "2027-03-01" };
  for (const period of ["day", "month"] as const) {
    expect(cashFlow(next, { period, anchor: "2027-02-10" })).toMatchObject({
      totals: { opening: 620, change: 0, closing: 620 },
      rows: [],
    });
  }
});
it("agrupa los movimientos del año por mes sin volver a contar la apertura", () => {
  const { rows, totals } = cashFlow(book, { period: "year", anchor: "2026-01-01" });
  expect(rows).toEqual([{ anchor: "2026-12-01", label: "Diciembre", incoming: 600, outgoing: 160 }]);
  expect(totals.closing).toBe(cashFlow(book, { period: "year", anchor: book.today }).totals.opening);
});
it("navega febrero bisiesto desde el último día de marzo", () => {
  const today = "2028-03-31";
  const march = cashRange({ period: "month", anchor: today }, today);
  expect(cashRange({ period: "month", anchor: march.previous! }, today)).toMatchObject({
    start: "2028-02-01",
    end: "2028-02-29",
    next: "2028-03-01",
  });
});
it("desglosa pagos, aportes y compras sin sumar deudas, cierres ni devoluciones de clientes", () => {
  const day = book.today;
  const base = { sequence: 1, day, label: "Luz", cents: 140, due: null, bill: null, snapshot: null };
  const result = cashFlow(
    {
      ...book,
      entries: [
        { ...base, kind: "bill" },
        { ...base, sequence: 2, kind: "payment", bill: 1, cents: 50 },
        { ...base, sequence: 3, kind: "deposit" },
        { ...base, sequence: 4, kind: "expense", label: "Gas" },
        { ...base, sequence: 5, kind: "withdrawal" },
        { ...base, sequence: 6, kind: "close", cents: 0 },
      ],
      paidPurchases: [{ version: 7, day, name: "Harina", supplier: "Molino", invoice: "123", cents: 75 }],
    },
    { period: "day", anchor: day },
  );
  expect(result.deposits.map((m) => m.cents)).toEqual([140]);
  expect(result.payments.map((m) => m.cents)).toEqual([-50, -140, -140, -75]);
  expect(result.payments[3].detail).toContain("Molino");
});
