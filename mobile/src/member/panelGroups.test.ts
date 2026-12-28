import { expect, it } from "vitest";
import { managementAccess, panelGroups, receiptGroups, type Summaries } from "./panelGroups";
import type { MemberGroupView } from "./types";

const groups = Array.from({ length: 10 }, (_, i) => ({
  id: String(i), slug: "grupo-" + i, name: "Grupo " + i, cycleYear: 2026, memberCount: 10, canManage: i === 8,
}));

function summary(overdueTotal = 0, dueDay?: string, closed = false, remaining = 0) {
  return { savedAt: null, data: {
    due: { overdueTotal, next: dueDay ? { dueDay } : null },
    closeout: closed ? { year: 2026 } : null,
    loans: [{ remaining }],
  } as MemberGroupView };
}

it("muestra el acceso en la tarjeta autorizada y lo deshabilita sin conexión", () => {
  expect(groups.filter(group => managementAccess(group, false) === "enabled")).toEqual([groups[8]]);
  expect(managementAccess(groups[8], true)).toBe("offline");
  expect(managementAccess(groups[0], true)).toBe("hidden");
  expect(managementAccess({ ...groups[8], canManage: undefined }, false)).toBe("hidden");
});

it("prioriza el atraso del décimo grupo y ordena los demás por vencimiento sin duplicar", () => {
  const data: Summaries = { 0: summary(0, "2027-01-12"), 2: summary(0, "2026-12-21"), 9: summary(12, "2027-01-02") };
  const panel = panelGroups(groups, data, "8");
  expect(panel.featured).toBe(groups[9]);
  expect(panel.payments).toEqual([groups[2], groups[0]]);
  expect(panel.previous).toBe(groups[8]);
  expect(panelGroups(groups, { ...data, 9: null }).featured).toBe(groups[2]);
});

it("separa cierres aprobados y préstamos pendientes, sin depender del año actual", () => {
  const panel = panelGroups(groups, { 0: summary(0, undefined, true), 4: summary(0, undefined, false, 80) });
  expect(panel.closed).toEqual([groups[0]]);
  expect(panel.open).toHaveLength(9);
  expect(panel.loans).toEqual([groups[4]]);
  expect(panelGroups([], {}).featured).toBeUndefined();
});

it("conserva orden y permisos de los 60 grupos al separar cierres y actualizar el panel", () => {
  const many = Array.from({ length: 60 }, (_, i) => ({
    ...groups[i % 10], id: String(i), slug: "grupo-" + i,
  }));
  const cards: Summaries = Object.fromEntries(many.map((g, i) => [g.id, summary(0, undefined, i % 3 === 0)]));
  const { open, closed } = panelGroups(many, cards);
  expect(open).toEqual(many.filter((_, i) => i % 3 !== 0));
  expect(closed).toEqual(many.filter((_, i) => i % 3 === 0));
  expect([...open, ...closed].filter(g => managementAccess(g, false) === "enabled")).toHaveLength(6);
  expect(panelGroups(closed, cards).open).toHaveLength(0);
  expect(panelGroups(open, cards).closed).toHaveLength(0);
});

it("Inicio y campana ordenan atrasos por fecha e identificador incluso con copias antiguas", async () => {
  const { activityFor } = await import("./activity");
  const cards = [null, "2026-11-03", "2026-10-01", "2026-10-01"].map((overdueSince, i) => {
    const card = summary(5).data;
    card.due.overdueSince = overdueSince;
    return { ...groups[i], card };
  });
  const data = Object.fromEntries(cards.map(g => [g.id, { data: g.card, savedAt: null }]));
  for (const list of [cards, [...cards].reverse()]) {
    const panel = panelGroups(list, data, "1");
    expect([panel.featured, ...panel.payments].map(g => g.id)).toEqual(["2", "3", "1", "0"]);
    expect(panel.previous?.id).toBe("1");
    expect(activityFor(list).map(item => item.group.id)).toEqual(["2", "3", "1", "0"]);
  }
});

it("excluye ciclos cerrados, desconocidos y cuentas a cargo al compartir comprobantes", () => {
  const selected = receiptGroups([
    groups[0], groups[1], groups[2],
    { ...groups[3], account: { id: "a", label: "A" } },
    { ...groups[4], card: summary().data },
  ], { 0: summary(), 1: summary(0, undefined, true), 3: summary() });
  expect(selected.map(group => group.id)).toEqual(["0", "4"]);
});
