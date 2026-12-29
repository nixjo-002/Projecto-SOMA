import { expect, it } from "vitest";
import { depositChoices, dueBreakdown, initialPhotoSource, paymentWindow, periodBalances, fillDue, lineError, quickAmount, paymentDistribution, allocation, cents, savingsLines, suggest } from "./paymentPlan";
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

it("añade solo lo disponible al cargo elegido, con multa y sin perder centavos", () => {
  expect(quickAmount(line, "", 3500)).toBe(2100);
  expect(quickAmount(line, "10,01", 99)).toBe(1100);
  expect(quickAmount(line, "20.99", 300)).toBe(2100);
  expect(quickAmount(line, "10", -100)).toBe(1000);
});

it("conserva la edición familiar cuando cambia el recibido y exige cuadrar", () => {
  const info = { today, name: "Ana", receipts: [], lines, family: { head: "h", people: [
    { id: "c", name: "Luis", lines: [{ ...line, id: "c" }] },
  ] } };
  const edits = { a: "21", c: "10" };
  expect(paymentDistribution(info, "h", 3099, edits)).toMatchObject({ values: edits, left: -1, valid: false });
  expect(paymentDistribution(info, "h", 3100, edits)).toMatchObject({ left: 0, valid: true });
});

const family = {
  today, name: "Ana", lines, receipts: [],
  family: { head: "h", people: [
    { id: "c", name: "Luis", lines: [
      { ...line, id: "hoy" },
      { ...line, id: "ayer", day: "2027-01-14", base: 400 },
      { ...line, id: "futuro", day: "2027-02-15" },
    ] },
    { id: "d", name: "Inés", lines: [{ ...line, id: "otra" }] },
  ] },
};

it("abona por persona en orden de vencimiento, sin anticipos ni sobrantes a otros familiares", () => {
  const plan = paymentDistribution(family, "h", 5000, null);
  expect(plan.sections.map(s => s.due)).toEqual([0, 2600, 2100]);
  const next = fillDue(plan, "c");
  expect(next).toEqual({ a: "21.00", ayer: "5.00", hoy: "21.00" });
  expect(plan.values).toEqual({ a: "21.00" });
  const after = paymentDistribution(family, "h", 5000, next);
  expect(after).toMatchObject({ left: 300, valid: false });
  expect(fillDue(after, "c")).toBeNull();
  expect(fillDue(after, "d")).toEqual({ ...next, otra: "3.00" });
});

it("preserva anticipos explícitos y abonos de otras personas al completar un pago parcial", () => {
  const edits = { a: "21", ayer: "1,01", futuro: "2", otra: "3" };
  const plan = paymentDistribution(family, "h", 3101, edits);
  expect(plan.sections[1]).toMatchObject({ due: 2499, advance: 200 });
  const next = fillDue(plan, "c");
  expect(next).toEqual({ ...edits, ayer: "5.00", hoy: "0.01" });
  expect(paymentDistribution(family, "h", 3101, next).valid).toBe(true);
});

it("no completa familiares con deudas del remitente ni con vínculos inválidos", () => {
  const plan = paymentDistribution(family, "h", 4200, { a: "20.99" });
  expect(fillDue(plan, "c")).toBeNull();
  expect(fillDue(plan, "h")).toEqual({ a: "21.00" });
  expect(fillDue(plan, "desconocido")).toBeNull();
  const broken = { ...family, family: { ...family.family, head: "" } };
  expect(fillDue(paymentDistribution(broken, "h", 4200, null), "c")).toBeNull();
  const repeated = { ...family, lines: [...lines, { ...line, id: "otra" }] };
  expect(fillDue(paymentDistribution(repeated, "h", 5200, null), "c")).toBeNull();
});

it("identifica el campo inválido y conserva el texto hasta corregirlo", () => {
  expect(lineError(line, "21,01")).toBe("limit");
  expect(lineError(line, "1,001")).toBe("format");
  expect(lineError(line, "0,00")).toBeNull();
  expect(lineError(line, "")).toBeNull();
  const plan = paymentDistribution(family, "h", 4200, { a: "21", futuro: "-1" });
  expect(plan.sections[1].invalid).toBe(true);
  expect(fillDue(plan, "c")).toBeNull();
});

it("muestra enero en diciembre sin aplicar anticipos ni mezclar el periodo con el vencimiento", () => {
  const january = [
    { ...line, fine: 0 },
    { ...line, id: "g", base: 50, fine: 0 },
    { ...line, id: "d", day: "2027-02-15", fine: 0 },
  ];
  const open = [...january, { ...line, id: "feb", day: "2027-02-15", period: "2027-02", fine: 0 }];
  const now = "2026-12-28";
  expect(paymentWindow(open, now, "2027-01")).toMatchObject({ visible: january, hasOther: true });
  expect(suggest(open, now, 1000)).toEqual({});
  expect(periodBalances(open, { a: "10" })).toEqual([{ period: "2027-01", assigned: 1000, remaining: 3050 }]);
  expect(periodBalances(open, { a: "20", g: "0,50", d: "20" })).toEqual([{ period: "2027-01", assigned: 4050, remaining: 0 }]);
  expect(paymentWindow(open, today, "2027-02").visible.map(l => l.id)).toEqual(["a", "g", "feb"]);
});

it("el segundo abono parte del saldo pendiente e incluye la multa solo una vez", () => {
  expect(periodBalances([{ ...line, base: 1000, fine: 25 }], { a: "10,25" }))
    .toEqual([{ period: "2027-01", assigned: 1025, remaining: 0 }]);
});

it("abre la fuente elegida solo con saldos verificados y sin un intento o comprobante previo", () => {
  const info = { groupId: "g", name: "Ana", today, lines, receipts: [] };
  for (const source of ["camera", "gallery"] as const) {
    expect(initialPhotoSource(source, info, false, false)).toBe(source);
    expect(initialPhotoSource(source, undefined, false, false)).toBeNull();
    expect(initialPhotoSource(source, { ...info, groupId: undefined }, false, false)).toBeNull();
    expect(initialPhotoSource(source, info, true, false)).toBeNull();
    expect(initialPhotoSource(source, info, false, true)).toBeNull();
    expect(initialPhotoSource(source, { ...info, lines: [] }, false, false)).toBeNull();
  }
  expect(initialPhotoSource("manual", info, false, false)).toBeNull();
  expect(initialPhotoSource(undefined, info, false, false)).toBeNull();
});

it("permite adjuntar una foto al pago familiar sin asignar importes a los dependientes", () => {
  const info = { groupId: "g", name: "Ana", today, lines: [], receipts: [],
    family: { head: "a", people: [{ id: "b", name: "Luis", lines }] } };
  expect(initialPhotoSource("gallery", info, false, false)).toBe("gallery");
  expect(paymentDistribution(info, "a", 500, null).items).toEqual([]);
});

it("incluye la multa una sola vez en el total y en el cobro, sin adelantar cuotas", () => {
  const capital = { ...line, type: "loan_capital", day: "2026-11-30", period: "2026-11", base: 10000, fine: 0 };
  const interest = { ...capital, id: "interest", type: "loan_interest", base: 500, fine: 600 };
  const info = { name: "Nora", today: "2026-12-29", lines: [capital, interest, { ...line, id: "future" }], receipts: [] };
  const due = dueBreakdown(info.lines, info.today);
  expect(due).toEqual({ total: 11100, fines: 600 });
  const plan = paymentDistribution(info, "nora", due.total, null);
  expect(plan.valid).toBe(true);
  expect(plan.items.map(i => [i.id, i.cents, i.fine])).toEqual([["a", 10000, 0], ["interest", 1100, 600]]);
  expect(paymentDistribution(info, "nora", 10500, null).sections[0].due).toBe(600);
  expect(dueBreakdown([{ ...interest, type: "fine", base: 600, fine: 0 }], info.today))
    .toEqual({ total: 600, fines: 600 });
});

it("respeta mínimo, cierre de depósitos y diciembre del grupo", () => {
  const config = { year: 2026, extraMin: 2000, extraUntil: "2026-11", december: true };
  expect(depositChoices(config, 1999, "2026-11-01").extra).toBe(false);
  expect(depositChoices(config, 2000, "2026-11-30").extra).toBe(true);
  expect(depositChoices(config, 2000, "2026-12-01")).toEqual({ extra: false, december: true });
  expect(depositChoices(config, 2000, "2027-12-01").december).toBe(false);
  expect(depositChoices(undefined, 2000, "2026-11-01").extra).toBe(false);
});
