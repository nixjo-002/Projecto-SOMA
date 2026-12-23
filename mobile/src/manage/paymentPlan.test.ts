import { expect, it } from "vitest";
import { paymentDistribution, allocation, cents, savingsLines, suggest } from "./paymentPlan";
const today = "2027-01-15";
const line = { id: "a", label: "Cuota", day: today, period: "2027-01", base: 2000, fine: 100 };
const lines = [line, { ...line, id: "b", day: "2027-02-15" }];
it("propone solo cargos vencidos o de hoy, sin anticipos", () => {
  const values = suggest(lines, today, cents("30,01"));
  expect(values).toEqual({ a: "21.00" });
  expect(allocation(lines, 3001, values)).toMatchObject({ valid: false, left: 901 });
  expect(allocation(lines, 3001, { ...values, b: "9,01" })).toMatchObject({ valid: true, balance: 1199 });
});
it("impide sobrepagos, cifras imprecisas y montos negativos", () => {
  for (const a of ["21.01", "1.999", "-1", "abc"])
    expect(allocation(lines, 2100, { a, b: "21" }).invalid).toBe(true);
  expect(allocation(lines, 0, {}).valid).toBe(false);
});

it("pagar con ahorro respeta el orden de vencimiento y solo permite los cargos habilitados", () => {
  const data = { name: "Ana", today, receipts: [], lines: [lines[1], { ...line, id: "extra" }, line] };
  expect(savingsLines(data)).toEqual([]);
  expect(savingsLines({ ...data, savings: { ids: ["b", "a"], people: [] } })).toEqual(lines);
});

it("deja el excedente sin asignar aunque dos familiares deban lo mismo", () => {
  const people = ["c", "d"].map(id => ({ id, name: id, lines: [{ ...line, id }] }));
  const info = { today, lines, name: "Ana", receipts: [], family: { head: "h", people } };
  const split = (edits: Record<string, string> | null) => paymentDistribution(info, "h", 4200, edits);
  expect(split(null)).toMatchObject({ values: { a: "21.00" }, left: 2100, valid: false });
  expect(split({ a: "20", c: "21", d: "1" })).toMatchObject({ priority: true, valid: false });
  const plan = split({ a: "21", c: "10", d: "11" });
  expect(plan).toMatchObject({ valid: true, familyHead: "h", left: 0 });
  expect(plan.sections.map(s => s.subtotal)).toEqual([2100, 1000, 1100]);
  expect(plan.items.map(i => i.owner)).toEqual(["h", "c", "d"]);
  expect(paymentDistribution({ ...info, lines: [] }, "h", 2100, { c: "21" }).valid).toBe(true);
});

it("bloquea repartos con vínculos incompletos o cargos duplicados", () => {
  const person = { id: "c", name: "Luis", lines: [line] };
  const split = (head: string, people: typeof person[]) => paymentDistribution(
    { today, name: "Ana", lines: [], receipts: [], family: { head, people } }, "h",
    2100 * people.length, { a: "21" });
  expect(split("", [person]).valid).toBe(false);
  expect(split("h", [{ ...person, id: "h" }]).valid).toBe(false);
  expect(split("h", [person, { ...person, id: "d" }]).valid).toBe(false);
});
