// Copia de mobile/src/business/suppliers.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { splitPurchase } from "./supplyOrders";
import type { Bill } from "./cash";
import { expect, it } from "vitest";
import { paymentOverview, suppliers, orderDraft, supplierAccounts } from "./suppliers";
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

it("distingue contado, abono y crédito sin arrastrar pagos o fechas al cambiar de opción", () => {
  const due = "2026-12-30";
  const draft = { amount: "3,15", due };
  expect(splitPurchase(800, { ...draft, mode: "full" })).toEqual({ paid: 800, remaining: 0, due: undefined });
  expect(splitPurchase(800, { ...draft, mode: "credit" })).toEqual({ paid: 0, remaining: 800, due });
  expect(splitPurchase(800, { ...draft, mode: "partial" })).toEqual({ paid: 315, remaining: 485, due });
  for (const amount of ["", "0", "8", "8.01", "-1"])
    expect(() => splitPurchase(800, { amount, due, mode: "partial" })).toThrow();
  expect(() => splitPurchase(800, { amount: "", due: "", mode: "credit" })).toThrow();
});

it("ordena saldos por vencimiento y excluye cuentas manuales y pagadas", () => {
  const first: Bill = {
    sequence: 1,
    supplier: "Molino",
    supply: 1,
    label: "#1 Molino",
    day: "2026-12-26",
    due: "2026-12-30",
    cents: 500,
    remaining: 300,
    kind: "bill",
    bill: null,
    snapshot: null,
  };
  const rows = supplierAccounts([
    first,
    { ...first, sequence: 3, supplier: "MOLINO", supply: 2, due: "2026-12-29", remaining: 200 },
    { ...first, sequence: 4, supplier: "Otro" },
    { ...first, sequence: 5, remaining: 0 },
    { ...first, sequence: 6, supply: null },
  ]);
  expect(rows.size).toBe(2);
  expect(paymentOverview(rows, "2026-12-30")).toEqual({ overdue: 200, upcoming: 600, total: 800 });
  expect(rows.get("molino")).toMatchObject({ remaining: 500, bills: [{ sequence: 3 }, { sequence: 1 }] });
});
