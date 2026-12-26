import { expect, it } from "vitest";
import { priceOffer } from "./catalogOffer";
const items = [
  { id: "a", price: 175 },
  { id: "b", price: 300 },
  { id: "c", price: 300 },
];
const offer = { kind: "combo" as const, percent: 10, products: ["a", "b"], end: "2030-01-01" };
it("aplica combos completos y deja intactas las demás fichas", () => {
  expect(priceOffer(items, offer, { a: 2, b: 1 }, false)[0].price).toBe(175);
  expect(priceOffer(items, offer, { a: 2, b: 2, c: 3 }, false).map((x) => x.price)).toEqual([158, 270, 300]);
});
it("exige un cupón validado y productos elegibles", () => {
  const coupon = { ...offer, kind: "coupon" as const };
  expect(priceOffer(items, coupon, { a: 1 }, false)[0].price).toBe(175);
  expect(priceOffer(items, coupon, { a: 1 }, true)[0].price).toBe(158);
  expect(priceOffer(items, coupon, { c: 1 }, true)[0].price).toBe(175);
});
