import { beforeEach, expect, it, vi } from "vitest";
import { orderDraftPayload, orderPreviewInput, pendingOrders, priceKey, replaceDraftCost } from "./orderDraft";
import type { Order } from "./orders";

const disk = new Map<string, string>();
vi.mock("../offline/files", () => ({
  localFiles: (user: string, prefix: string) => [...disk.keys()]
    .filter((key) => key.startsWith(user + "/" + prefix))
    .map((key) => key.slice(user.length + 1)),
  readText: async (user: string, key: string) => disk.get(user + "/" + key),
  writeText: async (user: string, key: string, raw: string | null) => {
    if (!raw) disk.delete(user + "/" + key);
  },
}));

beforeEach(() => disk.clear());

function store(user: string, shop: string, id: string) {
  disk.set(user + "/" + priceKey(shop, id), JSON.stringify({
    id, created_at: "2026-12-26",
    input: {
      product: "cake", quantity: 2, price: 450, photo: "photo", expectedCost: 600, save: true,
      extra: { name: "Rosas", charge: 50, cost: 25 },
    },
    snapshot: { product: { id: "cake" }, quantity: 2, price: 500, cost: 600, sale: 1000 },
  }));
  disk.set(user + "/order-" + shop + "-" + id, JSON.stringify({ name: "Sol" }));
}

it("recupera el precio y la referencia solo para el negocio y la cuenta originales", async () => {
  store("owner", "a", "first");
  store("owner", "b", "second");
  store("other", "a", "third");
  expect(await pendingOrders("owner", "a", [])).toMatchObject([
    { quote: { id: "first", input: { photo: "photo" } } },
  ]);
  expect(disk.size).toBe(6);
});

it("si se perdió la respuesta de confirmación limpia solo el pedido ya reservado", async () => {
  store("owner", "a", "first");
  store("owner", "a", "second");
  expect(await pendingOrders("owner", "a", [{ quote: "first" } as Order])).toMatchObject([{ quote: { id: "second" } }]);
  expect([...disk.keys()]).toEqual(["owner/price-a-second", "owner/order-a-second"]);
});

it("conserva un precio directo antes de elegir cliente sin duplicar una cotización guardada", () => {
  const empty = { customer: "", name: "", day: "", hour: "" };
  expect(orderDraftPayload(true, empty, empty)).toBe(JSON.stringify(empty));
  expect(orderDraftPayload(false, empty, empty)).toBeNull();
  expect(orderDraftPayload(false, empty, { ...empty, name: "Sol" })).toContain("Sol");
});

it("diferencia dos pedidos del mismo producto por cliente, fecha y hora", async () => {
  store("owner", "a", "first");
  store("owner", "a", "second");
  disk.set("owner/order-a-first", JSON.stringify({ customer: "c", day: "2026-12-28", hour: "13:00" }));
  disk.set("owner/order-a-second", JSON.stringify({ creating: true, name: "Sol", day: "2026-12-29", hour: "14:00" }));
  const list = await pendingOrders("owner", "a", [], [{ id: "c", name: "Mar", phone: "" }]);
  expect(list.map((d) => d.hint)).toEqual([
    expect.stringContaining("Mar · 28/12/2026 · 13:00 · 2 × "),
    expect.stringContaining("Sol · 29/12/2026 · 14:00 · 2 × "),
  ]);
});

it("recalcula sin guardar ni reenviar la foto y mantiene la referencia y el precio", async () => {
  store("owner", "a", "first");
  const [{ quote }] = await pendingOrders("owner", "a", []);
  expect(JSON.parse(JSON.stringify(orderPreviewInput(quote)))).toEqual({
    save: false, product: "cake", quantity: 2, price: 450, extra: { name: "Rosas", charge: 50, cost: 25 },
  });
  const snapshot = { ...quote.snapshot, cost: 800, profit: 200 };
  const updated = replaceDraftCost(quote, snapshot);
  expect(updated).toMatchObject({
    id: quote.id, previousCost: 600, snapshot, input: { ...quote.input, photo: "photo", expectedCost: 800, save: true },
  });
  disk.set("owner/" + priceKey("a", quote.id), JSON.stringify(updated));
  const [reopened] = await pendingOrders("owner", "a", []);
  expect(reopened.quote).toEqual(updated);
  expect(quote.input?.expectedCost).toBe(600);
  expect(() => replaceDraftCost(quote, { ...snapshot, sale: 1200 })).toThrow("precio");
  expect(() => replaceDraftCost(quote, { ...snapshot, quantity: 1 })).toThrow("precio");
});
