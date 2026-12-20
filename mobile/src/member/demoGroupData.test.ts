import scenarios from "./demoScenarios.json";
import { expect, it } from "vitest";
import { exampleBooks, exampleSummary, exampleForecast } from "./demoGroupData";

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

it("compara las 36 combinaciones contra la misma proyección sin préstamo", () => {
  const { base, cases } = scenarios;
  const cents = (n: number) => Math.round(n * 100);
  expect(new Set(cases.map((c) => c.amount + "-" + c.term)).size).toBe(36);
  expect(base.paid).toBe(exampleForecast.ownPaid + exampleForecast.ownPending);
  expect(base.payout).toBe(exampleForecast.payoutIfNot);
  for (const c of cases) {
    expect(c.term).toBeLessThanOrEqual(6);
    expect(c.payments).toHaveLength(c.term);
    expect(c.payments.reduce((sum, n) => sum + cents(n), 0)).toBe(cents(c.total));
    expect(cents(c.total)).toBe(cents(c.amount) + cents(c.cost));
    expect(cents(c.paid)).toBe(cents(base.paid) + cents(c.cost));
    expect(cents(c.net)).toBe(cents(c.payout) - cents(c.paid));
    expect(cents(c.difference)).toBe(cents(c.net) - cents(base.net));
    expect(c.reaches).toBe(c.paid >= c.goal);
  }
  expect(cases.some((c) => c.reaches && c.difference < 0)).toBe(true);
  expect(cases.some((c) => c.difference > 0)).toBe(true);
  expect(cases.some((c) => c.difference === 0)).toBe(true);
});
