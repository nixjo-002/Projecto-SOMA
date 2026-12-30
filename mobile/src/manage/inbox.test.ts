import { it, expect } from "vitest";
import { additions, noticeKey, target, unread, type Notice } from "./inbox";
import { managementLocation, nativePortfolioSlug } from "../management";
const row: Notice = {
  topic: "loans",
  name: "Grupo",
  slug: "grupo-2027",
  first: "030310bb-e910-4d24-a125-c81db129cc45",
  newest: "b",
  total: 2,
  latest: "2026-12-30T12:00:00Z",
};
it("agrupa sin contar cada movimiento como una alerta y separa grupos", () => {
  const other = { ...row, slug: "otro" };
  expect(unread([row, other], [noticeKey(row)])).toEqual([other]);
  expect(additions([row], [{ ...row, first: "b", total: 1 }])).toEqual([]);
  expect(additions([row], [{ ...row, newest: "a", latest: "2026-12-30T11:00:00Z" }])).toEqual([]);
  expect(additions([row], [{ ...row, newest: "c" }])).toHaveLength(1);
});
it("las rutas llevan a la solicitud real y a las listas administrativas", () => {
  const origin = "https://example.test";
  const location = managementLocation(origin + target(row), origin);
  expect(nativePortfolioSlug(location)).toBe(row.slug);
  expect(location?.review).toBe(row.first);
  expect(target({ ...row, topic: "services" })).toBe("/admin/subscriptions");
  expect(target({ ...row, topic: "receipts" })).toBe("/admin/receipt-review");
  expect(target({ ...row, topic: "cash" })).toBe("/admin/groups/grupo-2027?tab=pagos");
  expect(target({ ...row, slug: "../admin" })).toBeNull();
});

it("resolver el pendiente más reciente no vuelve a marcar como nuevo uno anterior", () => {
  const earlier = { ...row, newest: "old", latest: "2026-12-29T13:00:00Z" };
  expect(unread([earlier], [noticeKey(row)])).toEqual([]);
  expect(unread([row], [noticeKey(earlier)])).toEqual([row]);
});

it("etiqueta el importe de la primera solicitud y la hora local", async () => {
  const { preview } = await import("./inbox");
  expect(
    preview({
      ...row,
      total: 3,
      topic: "loans",
      amount: 250,
      operation: "request",
      person: "Luna - Ana",
      preview_at: "2026-12-31T01:45:00Z",
    }),
  ).toBe("Primero · Luna - Ana · Préstamo · $250.00 · 30 dic · 20:45");
});
