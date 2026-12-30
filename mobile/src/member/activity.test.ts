import { expect, it } from "vitest";
import { eventSummary, activityFor, activityPath, parseRead, reminderTimes } from "./activity";
import { demoActivity } from "./demoActivity";
import type { PanelGroup } from "./panelGroups";

const sample = demoActivity[1];
function club(day: string, overdueTotal = 0): PanelGroup {
  const card = sample.card!;
  return {
    ...sample,
    activity: [],
    card: { ...card, due: { overdueTotal, next: { dueDay: day, total: 50, count: 2 } } },
  };
}

it("prioriza atrasos y vencimientos sobre el historial sin mezclar grupos", () => {
  const items = activityFor([demoActivity[0], club("2027-06-30", 30)]);
  expect(items.map((i) => i.title)).toEqual([
    "Tienes pagos atrasados",
    "Tu pago vence hoy",
    "Comprobante registrado",
    "Comprobante en revisión",
  ]);
  expect(items[0].group.id).toBe(sample.id);
  expect(items[2].target).toBe("pagos");
  expect(activityFor(demoActivity).find((i) => i.target === "prestamo")?.title).toBe("Préstamo aprobado");
});

it("un cambio de estado vuelve a aparecer aunque se leyera la solicitud", () => {
  const single = (kind: "loan_pending" | "loan_rejected") =>
    activityFor([
      { ...sample, card: undefined, activity: [{ id: "123", kind, at: "2027-07-01T01:00:00Z" }] },
    ])[0];
  const pending = single("loan_pending");
  expect(single("loan_rejected").key).not.toBe(pending.key);
  expect(pending.detail).toBe("30 jun 2027 · 20:00");
  expect(parseRead(JSON.stringify([pending.key, 1, false]))).toEqual([pending.key]);
  expect(parseRead("incompleto")).toEqual([]);
});

it("no anuncia cuotas lejanas, anuladas por el cierre ni fechas vencidas", () => {
  expect(activityFor([club("2027-07-08")])).toHaveLength(0);
  const closed = club("2027-07-01");
  closed.card!.closeout = { paid: 60, entitlement: 80, remaining: 20 };
  expect(activityFor([closed]).map((i) => i.target)).toEqual(["grupo"]);
  expect(reminderTimes([closed, club("2027-06-29")], Date.parse("2027-06-30T11:00:00Z"))).toEqual([]);
});

it("agrupa diez grupos en una alarma a las nueve de Ecuador y cancela al quedar sin pendientes", () => {
  const list = Array.from({ length: 10 }, (_, i) => ({ ...club("2027-07-01"), id: String(i) }));
  expect(reminderTimes(list, Date.parse("2027-06-30T13:00:00Z"))).toEqual([
    String(Date.parse("2027-06-30T14:00:00Z")),
  ]);
  expect(reminderTimes(list, Date.parse("2027-06-30T15:00:00Z"))).toEqual([
    String(Date.parse("2027-07-01T14:00:00Z")),
  ]);
  expect(reminderTimes([], 0)).toEqual([]);
});

it("lleva al envío del aviso en su grupo y deja intactos los demás destinos", () => {
  const items = activityFor(demoActivity);
  expect(items.filter((i) => i.receiptId).map(activityPath)).toEqual([
    "/socio/los-cedros/pagos?receipt=r1",
    "/socio/los-cedros/pagos?receipt=r2",
  ]);
  expect(items.filter((i) => !i.receiptId).every((i) => !activityPath(i).includes("?"))).toBe(true);
});

it("separa avisos del responsable por cuenta y respeta avisos solo al titular", () => {
  const own = club("2027-06-30", 0);
  const managed = { ...own, account: { id: "soma", label: "SOMA" }, notify: true };
  const items = activityFor([own, managed, { ...managed, notify: false }]);
  expect(items).toHaveLength(2);
  expect(new Set(items.map((i) => i.key)).size).toBe(2);
  expect(activityPath(items.find((i) => i.group.account)!)).toContain("/pagos?cuenta=soma");
});

it("abre Caja en Pagos sin tratar el identificador del pago como un comprobante móvil", () => {
  const [item] = activityFor([
    {
      ...sample,
      card: undefined,
      activity: [{ id: "abc", kind: "payment_registered", at: "2026-12-30T15:00:00Z" }],
    },
  ]);
  expect(activityPath(item)).toBe(`/socio/${sample.slug}/pagos`);
});

it("desglosa la parte propia y dirige al movimiento sin poner el importe en la ruta", () => {
  const [payment, loan] = activityFor([
    {
      ...sample,
      card: undefined,
      activity: [
        {
          id: "v",
          kind: "payment_registered",
          at: "2026-12-30T14:41:00Z",
          parts: [
            { type: "loan_capital", amount: 64.5 },
            { type: "loan_interest", amount: 10 },
            { type: "fine", amount: 0.5 },
          ],
        },
        {
          id: "l",
          kind: "loan_approved",
          at: "2026-12-30T14:29:00Z",
          amount: 600,
          months: 4,
          firstDue: "2027-01-15",
        },
      ],
    },
  ]);
  expect(payment.title).toContain("$75.00");
  expect(payment.detail).toBe("Capital $64.50 · Interés $10.00 · Multa $0.50");
  expect(payment.at).toBe("30 dic 2026 · 09:41");
  expect(activityPath(payment)).toBe("/socio/" + sample.slug + "/pagos?payment=v");
  expect(loan.title).toBe("Préstamo aprobado · $600.00");
  expect(loan.detail).toBe("4 meses · Primera cuota el 15 de enero de 2027");
  expect(activityPath(loan)).toContain("?request=l");
});
it("mantiene la multa dentro del total vencido", () => {
  const group = club("2027-07-01", 26);
  group.card!.due.overdueParts = [
    { key: "fee", label: "Cuota", amount: 25, color: "" },
    { key: "fine", label: "Multa", amount: 1, color: "" },
  ];
  const [item] = activityFor([group]);
  expect(item.title).toContain("$26.00");
  expect(item.detail).toBe("Cuota $25.00 · Multa $1.00");
});

it("distingue el mes pagado de la fecha de registro, incluso en anticipos", () => {
  const event = { id: "p", kind: "payment_registered", at: "2026-12-29T15:00:00Z", parts: [{ type: "fee", amount: 40 }] } as const;
  const payment = { ...event, parts: [...event.parts] };
  const january = eventSummary({ ...payment, periods: ["2027-01"] });
  expect(january.at).toContain("2026");
  expect(january.detail).toBe("Para enero 2027 · Cuota $40.00");
  expect(eventSummary({ ...payment, periods: ["2026-11", "2027-01"] }).detail).toContain("noviembre 2026, enero 2027");
  expect(eventSummary(payment).detail).toBe("Cuota $40.00");
});
