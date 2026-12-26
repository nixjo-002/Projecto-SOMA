// Copia de mobile/src/business/suppliers.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { suppliers, orderDraft } from "./suppliers";
const a = {
  id: "a",
  supplier: "Andes",
  name: "Cacao",
  unit: "g",
  size: 500,
  cents: 400,
  created_at: "2026-12-25",
};
it("agrupa por proveedor sin perder el precio anterior ni mezclar presentaciones", () => {
  const rows = suppliers([
    a,
    { ...a, id: "b", supplier: "ANDES", cents: 420, created_at: "2026-12-26" },
    { ...a, id: "c", size: 250 },
    { ...a, id: "d", supplier: "Sur" },
  ]);
  expect(rows).toHaveLength(2);
  expect(rows[0].lines).toHaveLength(2);
  expect(rows[0].lines.find((l) => l.current.id === "b")?.previous).toEqual([a]);
});
it("limita la solicitud al proveedor y día elegidos sin compartir costos", () => {
  const item = { ...a, date: "2026-12-28", shortage: 860, packs: 2, gross: 900, cost: 800 };
  const lines = [item, { ...item, supplier: "Otra" }, { ...item, date: "2026-12-29" }];
  expect(orderDraft(lines, "andes", item.date)).toBe(
    "Hola, ¿me confirman disponibilidad y precio para el 28/12/2026?\n• Cacao · 2 × 500 g\nGracias.",
  );
  expect(orderDraft(lines, "Sur", item.date)).toBe("");
});
