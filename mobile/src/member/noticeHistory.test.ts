import { expect, it } from "vitest";
import { history, securityKey, silent } from "./noticeHistory";

it("conserva la primera aparición al resolver o sincronizar varias veces", () => {
  const item = { key: "p1", title: "Pago", source: "Grupos", at: 100 };
  const first = history([], [item, item]);
  expect(history(first, [])).toEqual([item]);
  expect(history(first, [{ ...item, at: 150 }])).toEqual([item]);
  const many = Array.from({ length: 130 }, (_, i) => ({ ...item, key: String(i) }));
  expect(history(first, many)).toEqual(many.slice(0, 120));
});
it("el silencio cruza medianoche y termina al inicio de la hora indicada", () => {
  const at = (hour: number) => new Date(2026, 11, 31, hour);
  expect([21, 22, 23, 0, 6, 7, 8].map((h) => silent("22", at(h)))).toEqual([
    false,
    true,
    true,
    true,
    true,
    false,
    false,
  ]);
  expect([19, 20, 7, 8].map((h) => silent("20", at(h)))).toEqual([false, true, true, false]);
  expect(silent(null, at(23))).toBe(false);
});
it("distingue revocación y bloqueo sin guardar el nombre en la clave", () => {
  const event = { device: "Privado", at: "2026-12-01", kind: "linked" as const };
  expect(securityKey(event)).not.toContain("Privado");
  expect(securityKey({ ...event, kind: "blocked" })).not.toBe(securityKey({ ...event, kind: "revoked" }));
});
