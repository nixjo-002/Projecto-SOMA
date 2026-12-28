import { expect, it } from "vitest";
import { supplyWarning, availableDelivery, deliveryHint, orderNotes, supplyCheck } from "./requestPlan";
import { type Order, previewSlot } from "./orders";
import type { Quote, Workshop } from "./model";
import type { Inquiry } from "./catalog";

const now = Date.parse("2027-02-01T14:00:00Z");
it("compares the requested time in continental Ecuador and highlights closures", () => {
  expect(deliveryHint("2027-02-01T09:00", [], "2027-02-01", now).warning).toContain("pasó");
  expect(deliveryHint("2027-02-01T09:01", [], "2027-02-01", now)).toEqual({
    label: "Hoy · 09:01",
    warning: "",
  });
  expect(deliveryHint("2027-02-02T10:00", ["2027-02-02"], "2027-02-01", now).warning).toContain(
    "sin entregas",
  );
});
it("preserves travel time and checks the agenda after consecutive closures", () => {
  const slot = previewSlot("2027-02-01", "12:00", 60, "30")!;
  const order = {
    starts: "2027-02-03T10:00",
    finishes: "2027-02-03T12:00",
    status: "confirmed",
    quote: "other",
  } as Order;
  expect(availableDelivery(slot, [order], ["2027-02-01", "2027-02-02"], undefined, now)).toBe(
    "2027-02-03T13:30",
  );
  expect(availableDelivery(slot, [order], ["2027-02-01", "2027-02-02"], "other", now)).toBe(
    "2027-02-03T12:00",
  );
});
it("keeps shared notes once and labels different instructions", () => {
  const inquiry = { product: "pan", notes: "Sin nueces" } as Inquiry;
  const products = [{ id: "pan", name: "Pan" }] as Workshop["products"];
  expect(orderNotes([inquiry, inquiry], products)).toBe("Sin nueces");
  expect(orderNotes([inquiry, { ...inquiry, notes: "" }], products)).toBe("Pan · Sin nueces");
});
const flour = {
  id: "a",
  name: "Harina",
  unit: "g",
  size: 1000,
  gross: 250,
  cost: 200,
  supplier: "Local",
  packs: 1,
};
const quote = { minutes: 60, shopping: { items: [flour], total: 200 } } as Quote;
const data: Pick<Workshop, "stock" | "purchases"> = {
  stock: {
    version: 1,
    lots: [
      {
        id: "flour",
        offer: "a",
        recipe: null,
        remaining: 60000,
        expiry: "2027-02-03",
        value: 120,
        created: "2027-01-31",
      },
    ],
    events: [],
  },
  purchases: { "2027-02-02": { items: [flour], count: 1, total: 200 } },
};
it("counts each lot once across lines and protects already scheduled production", () => {
  const before = JSON.stringify(data);
  expect(supplyCheck(data, [quote, quote], "2027-02-01T12:00")).toMatchObject([{ shortage: 150 }]);
  expect(supplyCheck(data, [quote], "2027-02-01T12:00")).toEqual([]);
  expect(JSON.stringify(data)).toBe(before);
});
it("checks expiry on each actual production day, even across midnight", () => {
  expect(supplyCheck(data, [quote, quote], "2027-02-03T23:30")).toMatchObject([{ shortage: 250 }]);
  expect(supplyCheck(data, [{ ...quote, shopping: undefined }], "2027-02-01T10:00")).toBeNull();
});
it("only shows the additional shortage when previous orders already need purchases", () => {
  const empty = { ...data, stock: { ...data.stock, lots: [] } };
  expect(supplyCheck(empty, [quote], "2027-02-01T10:00")).toMatchObject([{ shortage: 250 }]);
});
it("keeps shortages visible when accepting a sale", () => {
  expect(supplyWarning(null)).toContain("Verifica");
  expect(supplyWarning([])).toBe("");
  expect(supplyWarning(supplyCheck(data, [quote, quote], "2027-02-01T12:00"))).toContain("150 g de Harina");
});

it("respeta pedidos de la versión anterior antes de aceptar el siguiente encargo", () => {
  const next = { ...quote, shopping: { items: [{ ...flour, id: "b", gross: 500 }], total: 330 } };
  const input = { ...data, stock: { ...data.stock, versions: { a: "b" } } };
  expect(supplyCheck(input, [next], "2027-02-01T12:00")).toMatchObject([{ shortage: 150 }]);
});
