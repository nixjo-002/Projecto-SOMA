// Copia de mobile/src/business/inventory.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { stockValue, netPurchases, rawAmount } from "./inventory";
it("respeta las centésimas y exige unidades enteras", () => {
  expect(rawAmount("12,35", "g", "Harina")).toBe(1235);
  expect(rawAmount("2", "u", "Huevos")).toBe(200);
  expect(() => rawAmount("1,5", "u", "Huevos")).toThrow();
});
it("arrastra los paquetes previstos por fecha sin mezclar ofertas ni descontar preparados", () => {
  const item = {
    id: "a",
    size: 500,
    unit: "g",
    gross: 300,
    name: "Harina",
    supplier: "Sierra",
    packs: 1,
    cost: 360,
  };
  const day = { items: [item], count: 1, total: 360 };
  const lot = { id: "1", offer: "a", recipe: null, remaining: 10000, value: 80, created: "" };
  const result = netPurchases({
    purchases: { "2026-12-27": day, "2026-12-26": day, "2026-12-28": day },
    stock: {
      version: 3,
      events: [],
      lots: [
        lot,
        { ...lot, id: "2", offer: "b", remaining: 100000 },
        { ...lot, id: "3", offer: null, recipe: "masa" },
      ],
    },
  });
  expect(Object.values(result).map((d) => d.total)).toEqual([360, 0, 360]);
  expect(day.items[0].packs).toBe(1);
});

it("suma el valor de cada lote en centavos aunque se repita el proveedor", () => {
  expect(
    stockValue([
      { offer: "a", value: 382 },
      { offer: "a", value: 360 },
      { offer: null, value: 70 },
    ]),
  ).toEqual({ supplies: 742, prepared: 70, count: 2, total: 812 });
});

it("distingue un lote sin costo de un inventario vacío", () => {
  expect(stockValue([])).toEqual({ supplies: 0, prepared: 0, count: 0, total: 0 });
  expect(stockValue([{ offer: "a", value: 0 }]).count).toBe(1);
});
