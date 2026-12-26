// Copia de mobile/src/business/insights.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { percent, shiftMonth, supplyAlerts } from "./insights";

it("cambia de año sin saltar febrero ni depender de la zona del teléfono", () => {
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  expect(shiftMonth("2028-03", -1)).toBe("2028-02");
});
it("muestra pérdidas y evita calcular un margen sin ventas", () => {
  expect(percent(732, 2400)).toBe("30,5 %");
  expect(percent(-25, 100)).toBe("-25,0 %");
  expect(percent(0, 0)).toBe("—");
});
it("solo alerta el día en que falta una presentación completa", () => {
  const item = {
    id: "c",
    name: "Cacao",
    supplier: "Andes",
    unit: "g",
    size: 500,
    gross: 200,
    packs: 1,
    cost: 600,
  };
  const day = { items: [item], total: 600, count: 1 };
  expect(
    supplyAlerts({
      stock: { version: 0, lots: [], events: [] },
      purchases: { "2026-12-27": day, "2026-12-26": day },
    }),
  ).toEqual([{ ...item, shortage: 200, date: "2026-12-26" }]);
});
