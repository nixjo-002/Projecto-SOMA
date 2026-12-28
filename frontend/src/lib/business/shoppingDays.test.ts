// Copia de mobile/src/business/shoppingDays.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { shoppingList } from "./inventory";
import { shoppingAction, shoppingDays } from "./shoppingDays";

const today = "2026-12-31";
const tomorrow = "2027-01-01";
const offer = {
  id: "a",
  size: 500,
  unit: "g",
  created_at: today,
  cents: 330,
  supplier: "Trigal",
  name: "Harina",
};
const order = { offer: "old", number: 5, expected: today, packs: 2, received: 1, cancelled: false };
const day = { items: [{ ...offer, gross: 750, packs: 2, cost: 400 }], count: 1, total: 400 };
function input(supplies = [order]) {
  return {
    stock: { version: 1, lots: [], events: [], versions: { old: "a" }, supplies },
    offers: [offer],
    purchases: { [tomorrow]: day, [today]: day },
  };
}

it("reserva una sola vez lo pendiente y copia solo lo que falta comprar", () => {
  const data = input();
  const days = shoppingDays(data, today);
  expect(days[today].buy).toMatchObject([{ ordered: 1, packs: 1, shortage: 250, cost: 330 }]);
  expect(shoppingList(days[today])).toBe("Trigal\n• Harina · 1 × 500 g");
  expect(days[tomorrow].buy).toMatchObject([{ ordered: 0, packs: 1, shortage: 500 }]);
  expect(data).toEqual(input());
  expect(data.stock.lots).toEqual([]);
  expect(order.received).toBe(1);
});
it("una orden para mañana no resuelve la compra de hoy", () => {
  const days = shoppingDays(input([{ ...order, expected: tomorrow }]), today);
  expect(days[today].buy).toMatchObject([{ packs: 2, verify: tomorrow }]);
  expect(shoppingAction(days[today], today)?.page).toBe("purchases/" + today);
  expect(days[tomorrow].total).toBe(0);
  expect(shoppingAction(days[tomorrow], today)?.page).toBe("suppliers/orders");
  expect(shoppingList(days[tomorrow])).toBe("");
});
it("revisa las órdenes atrasadas y omite las canceladas y recibidas", () => {
  const days = shoppingDays(
    input([
      { ...order, cancelled: true },
      { ...order, received: 2 },
      { ...order, expected: "2026-12-30" },
    ]),
    today,
  );
  expect(days[today].buy).toMatchObject([{ packs: 2, verify: "2026-12-30" }]);
  expect(days[tomorrow].waiting).toEqual([]);
});
