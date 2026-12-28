// Copia de mobile/src/business/dailyBrief.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import type { Recipe, Workshop } from "./model";
import type { Order } from "./orders";
import type { Lot } from "./inventory";
import { dayPlan } from "./dayPlan";
import { dailyBrief, batchCapacity, expiryWindow } from "./dailyBrief";

const today = "2026-12-31",
  tomorrow = "2027-01-01";
const order: Order = {
  quote: "q",
  product: "Pan",
  customer: "c",
  status: "confirmed",
  quantity: 1,
  starts: today + "T10:00",
  finishes: today + "T11:00",
  delivery: today + "T12:00",
  sale: 800,
  buffer: 60,
  notes: "",
  entries: [],
};
const recipe: Recipe = {
  id: "r",
  family: "r",
  revision: 1,
  portions: 4,
  active: 20,
  waiting: 0,
  hourly: 0,
  extras: 0,
  steps: "",
  name: "Pan",
  ingredients: [
    { id: "egg", name: "Huevo", size: 10, supplier: "Tienda", cents: 200, quantity: 1, unit: "u", waste: 10 },
    { id: "flour", name: "Harina", size: 1000, supplier: "Tienda", cents: 100, quantity: 100, unit: "g" },
  ],
  components: [],
};
const data = {
  orders: [order],
  purchases: {},
  stock: { lots: [] },
  offers: [],
  recipes: [],
  quotes: [{ id: "q", snapshot: { recipe } }],
} as unknown as Workshop;
function brief(input: Workshop) {
  return dailyBrief(input, dayPlan(input.orders, Date.parse(today + "T08:00:00-05:00")));
}
function lot(offer: string, remaining: number, expiry: string | null = null): Lot {
  return { offer, remaining, expiry, id: offer, recipe: null, value: 0, created: "" };
}
it("separa atrasos, agrupa entregas y respeta anticipos y fechas de cobro", () => {
  const orders: Order[] = [
    { ...order, cart: "cart", entries: [{ sequence: 1, created: "", method: "cash", cents: 300 }] },
    { ...order, cart: "cart", quote: "b" },
    { ...order, quote: "c", status: "ready", delivery: "2026-12-30T12:00" },
    { ...order, quote: "d", status: "delivered", paymentDue: tomorrow },
    { ...order, quote: "e", status: "cancelled" },
    { ...order, quote: "f", status: "delivered", paymentDue: today },
  ];
  expect(brief({ ...data, orders })).toMatchObject({ scheduled: 1, past: 1, collect: 2900 });
});
it("usa la oferta exacta y redondea las piezas una vez para todas las tandas", () => {
  const lots = [lot("egg", 1000), lot("flour", 90000, today), lot("other", 100000)];
  expect(batchCapacity(recipe, lots, today)).toBe(9);
  expect(batchCapacity(recipe, lots, tomorrow)).toBe(0);
  expect(batchCapacity({ ...recipe, components: [{ recipe: "r", quantity: 1 }] }, lots, today)).toBeNull();
  expect(brief({ ...data, stock: { ...data.stock, lots } }).alerts.at(-1)?.title).toBe("9 tandas posibles");
});
it("filtra vencidos y próximos sin alterar el inventario", () => {
  const lots = [
    lot("milk", 30, tomorrow),
    lot("egg", 100, "2026-12-29"),
    lot("flour", 0, today),
    lot("water", 400),
    lot("fruit", 30, "2027-01-02"),
  ];
  expect(expiryWindow(lots, tomorrow).map((l) => l.offer)).toEqual(["egg", "milk"]);
  expect(lots[0].offer).toBe("milk");
});
it("avisa de una orden pendiente antes de volver a comprar", () => {
  const item = {
    id: "egg",
    name: "Huevo",
    gross: 8,
    unit: "u",
    size: 12,
    packs: 1,
    cost: 250,
    supplier: "Granja",
  };
  const input = { ...data, purchases: { [today]: { items: [item], total: 250, count: 1 } } };
  expect(brief(input).alerts[0].page).toBe("purchases/" + today);
  const supplies = [{ number: 5, offer: "egg", expected: today, packs: 1, received: 0, cancelled: false }];
  expect(brief({ ...input, stock: { ...data.stock, supplies } }).alerts[0].page).toBe("suppliers/orders");
});

it("cuenta harina comprada con otro precio para calcular las tandas de hoy", () => {
  expect(batchCapacity(recipe, [lot("egg", 300), lot("new", 20000)], today, { flour: "new" })).toBe(2);
});
