// Copia de mobile/src/business/orders.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import {
  laterDelivery,
  startsInPast,
  unusedQuotes,
  earlierSlot,
  due,
  paid,
  previewSlot,
  overlaps,
  type Order,
} from "./orders";
const order: Order = {
  quote: "q",
  customer: "a",
  status: "confirmed",
  starts: "2027-01-01T10:00",
  finishes: "2027-01-01T11:00",
  delivery: "2027-01-01T11:00",
  buffer: 0,
  notes: "",
  quantity: 1,
  product: "Caja",
  sale: 1800,
  entries: [
    { sequence: 1, cents: 600, method: "cash", created: "" },
    { sequence: 2, cents: -100, method: "cash", created: "" },
  ],
};
it("mantiene las deudas después de entregar y distingue cancelaciones", () => {
  expect(paid(order)).toBe(500);
  expect(due({ ...order, status: "delivered" })).toBe(1300);
  expect(due({ ...order, status: "cancelled", entries: [] })).toBe(0);
});
it("resta el tiempo de traslado y permite tandas contiguas", () => {
  expect(previewSlot("2027-01-01", "0100", 70, "20")?.starts).toBe("2026-12-31T23:30");
  expect(previewSlot("2027-02-29", "10:00", 60, "0")).toBeNull();
  expect(previewSlot("2027-01-01", "24:00", 60, "0")).toBeNull();
  expect(overlaps(previewSlot("2027-01-01", "12:00", 60, "0")!, order)).toBe(false);
  expect(overlaps(previewSlot("2027-01-01", "12:00", 60, "1")!, order)).toBe(true);
  expect(overlaps(order, { ...order, status: "ready" })).toBe(false);
});
it("busca una franja libre antes de varios pedidos sin mover la entrega", () => {
  const first = { ...order, quote: "z", starts: "2027-01-01T09:00", finishes: "2027-01-01T10:00" };
  const slot = previewSlot("2027-01-01", "11:30", 60, "0")!;
  expect(earlierSlot(slot, [first, order], undefined, 0)).toEqual({ start: "2027-01-01T08:00", buffer: 150 });
  expect(earlierSlot(slot, [first, order], "q", 0)).toBeNull();
  expect(earlierSlot(slot, [first, order], undefined, Date.parse("2027-01-01T08:30-05:00"))).toBeNull();
});

it("ofrece otra entrega tras dos reservas contiguas y conserva la pausa", () => {
  const slot = previewSlot("2027-01-01", "1100", 60, "15")!;
  const second = { ...order, quote: "q2", starts: "2027-01-01T11:00", finishes: "2027-01-01T12:00" };
  const now = Date.parse("2027-01-01T09:00-05:00");
  expect(laterDelivery(slot, [second, order], undefined, now)).toBe("2027-01-01T13:15");
  expect(laterDelivery(slot, [order], "q", now)).toBe(slot.delivery);
  expect(laterDelivery(slot, [{ ...order, status: "cancelled" }], undefined, now)).toBe(slot.delivery);
});

it("propone el día siguiente cuando ya no cabe la preparación de hoy", () => {
  const slot = previewSlot("2026-12-31", "2330", 60, "10")!;
  const now = Date.parse("2026-12-31T23:58-05:00");
  expect(startsInPast(slot, now)).toBe(true);
  expect(startsInPast(slot, Date.parse("2026-12-31T22:20-05:00"))).toBe(false);
  expect(laterDelivery(slot, [], undefined, now)).toBe("2027-01-01T01:10");
});

it("solo permite reutilizar cotizaciones sin pedido, incluso si hubo cancelación", () => {
  const quotes = ["a", "b", "c"].map((id) => ({
    id,
    created_at: "",
    snapshot: {} as import("./model").Quote,
  }));
  const orders: Order[] = [
    { ...order, quote: "a", status: "cancelled" },
    { ...order, quote: "b" },
  ];
  const pending = { ...quotes[2], id: "web", webRequest: true };
  expect(unusedQuotes({ quotes: [...quotes, pending], orders })).toEqual([quotes[2]]);
});
