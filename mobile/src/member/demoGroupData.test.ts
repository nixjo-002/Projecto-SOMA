import { timeline } from "./moneyTimeline";
import exampleForecast from "./demoClosing.json";
import { expect, it } from "vitest";
import { exampleHistory, exampleBooks, exampleSummary } from "./demoGroupData";

it("concilia entradas y capital en uso del ejemplo", () => {
  const d = exampleSummary;
  expect(d.months.reduce((sum, m) => sum + m.amount, 0)).toBe(d.inflows);
  expect(Object.values(d.sources).reduce((sum, amount) => sum + amount, 0)).toBe(d.inflows);
  expect(d.loans.lent - d.loans.returned + d.activities.exposed).toBe(d.inUse);
  const f = exampleForecast;
  expect(f.goal - f.ownPaid - f.ownPending).toBeCloseTo(f.gap, 8);
});

it("concilia cada bolsa del ejemplo con el detalle de las operaciones", () => {
  const books = exampleBooks;
  for (const [key, bucket] of Object.entries(books.buckets)) {
    const shares = books.ventures.map((v) => v.positions[key]).filter(Boolean);
    expect(shares.reduce((n, p) => n + p.myFunded, 0)).toBe(bucket.funded);
    expect(shares.reduce((n, p) => n + p.outstanding, 0)).toBe(bucket.lent);
    expect(shares.reduce((n, p) => n + p.myEarned, 0)).toBe(bucket.earned);
    expect(bucket.free).toBe(bucket.contributed + bucket.earned - bucket.lent);
  }
  expect(books.ventures.reduce((n, v) => n + v.myEarned, 0)).toBe(books.earned);
  expect(books.ventures.reduce((n, v) => n + v.outstanding, 0)).toBe(books.inUse);
});

it("Mi cierre suma lo que se devuelve una sola vez", () => {
  const d = exampleForecast;
  expect(d.total).toBeCloseTo(d.fee + d.agasajo + d.extra + d.interest, 8);
  expect(d.pending).toBe(150);
  expect(d.interest).not.toBe(d.attributed);
});

it("reconstruye las bolsas desde los movimientos del ejemplo", () => {
  for (const [key, b] of Object.entries(exampleBooks.buckets)) {
    const rows = exampleHistory.events.filter((e) => e.bucket === key);
    const total = (kind: string) => rows.reduce((sum, e) => sum + (e.kind === kind ? e.amount : 0), 0);
    expect(total("deposit")).toBe(b.contributed);
    expect(total("funding")).toBe(b.funded);
    expect(total("return")).toBe(b.capitalReturned);
    expect(rows.reduce((sum, e) => sum + (e.earned ?? 0), 0)).toBe(b.earned);
  }
});

it("agrupa cada abono por operación y día sin mezclar los aportes", () => {
  const rows = timeline(exampleHistory.events);
  const loan = rows.filter((e) => e.operation === "Préstamo · 2");
  expect(loan.map((e) => [e.day, e.amount, e.earned])).toEqual([
    ["2027-06-10", 30, 6],
    ["2027-05-10", 30, 6],
    ["2027-04-10", 120, 0],
  ]);
  expect(rows.filter((e) => e.kind === "deposit")).toHaveLength(13);
});
