import { expect, it } from "vitest";
import { changes, noticeRoute, none } from "./noticeModel";
import { demoActivity } from "./demoActivity";
import type { PanelGroup } from "./panelGroups";

const prefs = { loans: true, payments: true, registration: "a" };
const group: PanelGroup = {
  ...demoActivity[0],
  activity: [
    { id: "1", kind: "payment_registered", at: "2026-12-30" },
    { id: "2", kind: "receipt_registered", at: "2026-12-30" },
    { id: "3", kind: "loan_approved", at: "2026-12-30" },
    { id: "4", kind: "loan_pending", at: "2026-12-30" },
  ],
};
it("no convierte el historial en avisos y agrupa las novedades por categoría", () => {
  const initial = changes([group], prefs, null);
  expect(initial.alerts).toEqual([]);
  expect(changes([group], prefs, initial.keys).alerts).toEqual([]);
  expect(changes([group], prefs, []).alerts).toHaveLength(2);
  expect(changes([group], { ...prefs, payments: false }, []).alerts).toEqual([
    { category: "loans", club: group.id },
  ]);
  expect(changes([group], none, []).alerts).toEqual([]);
});
it("solo abre una ruta propia del grupo autorizado con registro vigente", () => {
  const data = { category: "payments", club: group.id, registration: "a" };
  expect(noticeRoute([group], prefs, data)).toBe(`/socio/${group.slug}/pagos`);
  expect(noticeRoute([group], prefs, { ...data, category: "loans" })).toBe(`/socio/${group.slug}/prestamo`);
  expect(noticeRoute([group], prefs, { ...data, category: "../admin" })).toBeUndefined();
  expect(noticeRoute([group], prefs, { ...data, registration: "b" })).toBeUndefined();
  expect(noticeRoute([], prefs, data)).toBeUndefined();
  expect(noticeRoute([{ ...group, account: { id: "other", label: "Otra" } }], prefs, data)).toBeUndefined();
});
