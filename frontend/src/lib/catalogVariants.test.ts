import { expect, it } from "vitest";
import { catalogCards } from "./catalogVariants";
import { priceOffer } from "./catalogOffer";

const small = {
  id: "a",
  name: "Mini",
  category: "Individual",
  price: 500,
  pictured: false,
  variantGroup: "Torta",
};
const large = {
  id: "b",
  name: "Familiar",
  category: "Fiesta",
  price: 800,
  pictured: true,
  variantGroup: " tortA ",
};

it("reúne las variantes y conserva los precios y las identidades de cada línea", () => {
  const items = priceOffer(
    [small, large],
    { kind: "auto", products: ["b"], percent: 50, end: "2090-01-01" },
    {},
    false,
  );
  const [card] = catalogCards(items);
  expect(card).toMatchObject({ grouped: true, title: "Torta", product: { id: "b" }, minimum: 400 });
  expect(card.options.map((p) => [p.id, p.price])).toEqual([
    ["a", 500],
    ["b", 400],
  ]);
  expect(catalogCards(items, "Individual")[0].product.id).toBe("a");
  expect(catalogCards(items, "Otra")).toHaveLength(0);
});

it("no fuerza un selector si solo queda una variante ni agrupa productos sin título compartido", () => {
  expect(catalogCards([small])[0]).toMatchObject({ grouped: false, title: "Mini" });
  expect(catalogCards([small, large].map((p) => ({ ...p, variantGroup: "" })))).toHaveLength(2);
});
