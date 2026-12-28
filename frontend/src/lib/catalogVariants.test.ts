import { expect, it } from "vitest";
import { catalogCards, variantLabel } from "./catalogVariants";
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
  expect(catalogCards(items, "Individual")[0]).toMatchObject({
    grouped: false, title: "Torta · Mini", minimum: 500, options: [{ id: "a" }],
  });
  expect(catalogCards(items, "Otra")).toHaveLength(0);
});

it("no fuerza un selector si solo queda una variante ni agrupa productos sin título compartido", () => {
  expect(catalogCards([small])[0]).toMatchObject({ grouped: false, title: "Torta · Mini" });
  expect(catalogCards([small, large].map((p) => ({ ...p, variantGroup: "" })))).toHaveLength(2);
});

it("distingue tamaños iguales de productos diferentes", () => {
  expect(["Torta", "Pan", ""].map((variantGroup) => variantLabel({ variantGroup, name: "Grande" })))
    .toEqual(["Torta · Grande", "Pan · Grande", "Grande"]);
});

it("solo infiere presentaciones inequívocas en la misma categoría cuando se solicita", () => {
  const unit = { ...small, name: "Brownies · unidad", variantGroup: "" };
  const box = { ...unit, id: "b", name: "Brownies · caja de 4" };
  expect(catalogCards([unit, box])).toHaveLength(2);
  expect(catalogCards([unit, box], "", true)[0]).toMatchObject({
    title: "Brownies", labels: ["unidad", "caja de 4"], grouped: true,
  });
  for (const change of [{ category: "Otra" }, { variantGroup: "Especial" }, { name: "Brownies · sin azúcar" }]) {
    expect(catalogCards([unit, { ...box, ...change }], "", true)).toHaveLength(2);
  }
  expect(catalogCards([unit, box, { ...box, id: "c" }], "", true)).toHaveLength(3);
});
