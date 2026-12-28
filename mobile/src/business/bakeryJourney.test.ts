import { it, expect } from "vitest";
import { forecast } from "./cash";
import { shoppingDays } from "./shoppingDays";
import { supplyAlerts } from "./insights";
import { counterChoices, counterInput, madeSeparately, cartItems } from "./counterSale";
import { finishPreparation } from "./finishPreparation";
const today = "2026-12-27";
const stock = { version: 1, lots: [], events: [], inventoryMode: "off" as const, today };
const item = {
  id: "a",
  size: 1000,
  unit: "g",
  name: "Harina",
  supplier: "Sol",
  packs: 1,
  cost: 600,
  gross: 500,
};
const purchases = { "2026-12-28": { items: [item], count: 1, total: 600 } };
const data = { stock, purchases, offers: [], orders: [] };
it("no inferir faltantes sin inventario", () => {
  expect(shoppingDays(data, today)).toEqual({});
  expect(supplyAlerts(data)).toHaveLength(0);
});
it("caja no debe comprometer compras basadas en stock desconocido", () => {
  const f = forecast({ today, balance: 500, days: [], entries: [], bills: [] }, data);
  expect(f.available).toBe(500);
});
it("ya preparé una torta por fuera, queda una porción en SOMA", () => {
  const [c] = counterChoices(
    [
      {
        id: "p",
        family: "p",
        revision: 1,
        recipe: "r",
        portions: 12,
        name: "Torta",
        packaging: 0,
        price: 2000,
        pictured: false,
      },
    ],
    [{ recipe: "r", remaining: 1 }],
    today,
  );
  expect(() => counterInput(c, "1", "20", "10", "cash", 1)).toThrow();
  const separate = madeSeparately(c);
  expect(cartItems([{ choice: separate, price: 2000, quantity: 1, unitCost: 1000 }])[0]).toMatchObject({
    separate: true,
    source: "external",
  });
  expect(counterInput(separate, "1", "20", "10", "cash", 1).source).toBe("external");
});
it("sin inventario no se pregunta qué ocurrió con las porciones", () => {
  const run = {
    withoutStock: true,
    estimated: 150,
    packaging: 0,
    steps: [
      {
        recipe: "r",
        name: "Torta",
        fresh: 1,
        produced: 4,
        active: 5,
        extras: 0,
        supplies: [],
        required: 1,
        batches: 1,
        revision: 1,
        hourly: 0,
      },
    ],
  };
  expect(finishPreparation(run, {})).toMatchObject({ body: { yields: [{ keep: 0 }] } });
});
