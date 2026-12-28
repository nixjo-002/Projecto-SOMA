import { beforeEach, expect, it, vi } from "vitest";
import { pendingOrders, priceKey } from "./orderDraft";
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
    id, input: { product: "cake", photo: "photo" }, snapshot: { product: { id: "cake" } },
  }));
  disk.set(user + "/order-" + shop + "-" + id, JSON.stringify({ name: "Sol" }));
}

it("recupera el precio y la referencia solo para el negocio y la cuenta originales", async () => {
  store("owner", "a", "first");
  store("owner", "b", "second");
  store("other", "a", "third");
  expect(await pendingOrders("owner", "a", [])).toMatchObject([
    { id: "first", input: { photo: "photo" } },
  ]);
  expect(disk.size).toBe(6);
});

it("si se perdió la respuesta de confirmación limpia solo el pedido ya reservado", async () => {
  store("owner", "a", "first");
  store("owner", "a", "second");
  expect(await pendingOrders("owner", "a", [{ quote: "first" } as Order])).toMatchObject([{ id: "second" }]);
  expect([...disk.keys()]).toEqual(["owner/price-a-second", "owner/order-a-second"]);
});
