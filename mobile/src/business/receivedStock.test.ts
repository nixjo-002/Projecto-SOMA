import { expect, it } from "vitest";
import { receivedProducts, resaleEstimate } from "./receivedStock";
import type { Offer, Product } from "./model";

const source = { id: "blue", name: "Camiseta", unit: "u" } as Offer;
const line = { offer: "blue", units: 20, cents: 10000 };
const product = {
  id: "shirt",
  name: "Camiseta",
  family: "shirt",
  revision: 1,
  portions: 1,
  recipe: null,
} as Product;

it("agrupa por referencia y nunca enlaza productos por nombre", () => {
  const another = { ...source, id: "red" };
  const { rows, manual } = receivedProducts(
    [line, { ...line, units: 2, cents: 700 }, { ...line, offer: "red" }, { ...line, offer: "other" }],
    [source, another],
    [product],
  );
  expect(rows.map((r) => r.line)).toEqual([
    { offer: "blue", units: 22, cents: 10700 },
    { ...line, offer: "red" },
  ]);
  expect(rows[0].products).toEqual([]);
  expect(manual).toEqual([product]);
});
it("solo permite escoger artículos manuales de una unidad y omite versiones anteriores", () => {
  const linked = { ...product, id: "v2", revision: 2, stockOffer: source.id };
  const { rows, manual } = receivedProducts(
    [line],
    [source],
    [
      product,
      linked,
      { ...product, family: "batch", recipe: "recipe" },
      { ...product, family: "pack", portions: 2 },
    ],
  );
  expect(rows[0].products).toEqual([linked]);
  expect(manual).toEqual([]);
});
it("calcula el margen sobre la venta, incluye empaque y no confunde costo con precio", () => {
  expect(resaleEstimate(line, "0", "8")).toEqual({ cost: 500, profit: 300, suggested: 715 });
  expect(resaleEstimate(line, "0,25", "")).toEqual({ cost: 525, profit: null, suggested: 750 });
  expect(resaleEstimate(line, "0,25", "4")?.profit).toBe(-125);
  expect(resaleEstimate(line, "-1", "8")).toBeNull();
  expect(resaleEstimate({ ...line, units: 3, cents: 100 }, "0", "0.34")?.suggested).toBe(48);
});

it("mantiene la diferencia entre los importes mostrados al repartir un centavo", () => {
  expect(resaleEstimate({ ...line, units: 2, cents: 501 }, "0", "3")).toMatchObject({
    cost: 251,
    profit: 49,
  });
});
