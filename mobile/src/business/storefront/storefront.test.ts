import { expect, it } from "vitest";
import { editor, themes } from "../catalog";
import { previewShop } from "../draftShop";
import { catalogCards } from "./catalogVariants";
import { priceOffer } from "./catalogOffer";
import { design, featuredItem, rgba, searchTerm } from "./design";
import { coverScore } from "./coverScore";
import { logoPalette } from "./logoPalette";
import { previewFocus } from "./previewFocus";
import { priceOffer as webPrice } from "../../../../frontend/src/lib/catalogOffer";
import { catalogCards as webCards } from "../../../../frontend/src/lib/catalogVariants";
import { logoPalette as webPalette } from "../../../../frontend/src/app/catalogo/borrador/logoPalette";
import { coverScore as webScore } from "../../../../frontend/src/app/catalogo/borrador/coverScore";

const shop = previewShop({
  name: "Prueba",
  draft: editor(null),
  ids: [],
  products: [],
  theme: "miel",
  accent: "",
  intro: "",
  categories: {},
  logo: "",
  focus: "",
});
const items = ["entera", "porción"].map((label, i) => ({
  id: String(i),
  name: "Torta · " + label,
  category: "Postres",
  pictured: true,
  price: 999 + i,
}));
it("presenta los ocho estilos con las portadas y formatos de cada pantalla", () => {
  const views = new Set<string>();
  for (const { id } of themes) {
    const input = {
      ...shop,
      theme: id,
      profile: {
        ...shop.profile,
        cover: "pc",
        mobileCover: "mobile",
        desktop: "list" as const,
        mobile: "grid" as const,
      },
    };
    const desktop = design(input, true);
    expect(desktop).toMatchObject({ cover: "pc", list: true });
    expect(design(input, false)).toMatchObject({ cover: "mobile", list: false });
    views.add(desktop.accent);
  }
  expect(views.size).toBe(8);
});
it("respeta la portada alternativa y el foco de la sección que cambia", () => {
  const first = { shop, desktop: false, focus: "", live: "sections" as const };
  const next = {
    ...first,
    shop: {
      ...shop,
      profile: {
        ...shop.profile,
        mobileCover: "a",
        sections: [{ kind: "banner" as const, title: "Nuevo", text: "", refs: ["a"] }],
      },
    },
  };
  expect(design(next.shop, true).cover).toBe("a");
  expect(previewFocus(next, first)).toBe("section-0");
  expect(previewFocus(next, next)).toBeUndefined();
  expect(previewFocus({ ...next, focus: "a" }, next)).toBe("item-a");
});
it("reúne formatos como la tienda pública y conserva sus precios en centavos", () => {
  const cards = catalogCards(items, "", true);
  expect(cards).toEqual(webCards(items, "", true));
  expect(cards).toHaveLength(1);
  expect(cards[0].minimum).toBe(999);
  expect(catalogCards(items, "", false)).toHaveLength(2);
});
for (const kind of ["auto", "combo", "coupon"] as const)
  it("aplica la misma promoción que la web · " + kind, () => {
    const offer = { kind, products: ["0", "1"], percent: 17, end: "2027-12-31" };
    for (const coupon of [true, false])
      for (const qty of [0, 1, 2]) {
        const cart = { "0": 1, "1": qty };
        expect(priceOffer(items, offer, cart, coupon)).toEqual(webPrice(items, offer, cart, coupon));
      }
    expect(priceOffer(items, offer, { "0": 1, "1": 1 }, true)[0].price).toBe(829);
  });
it("convierte píxeles Android sin perder transparencia y puntúa como la web", () => {
  const pixels = rgba([0xff123456 | 0, 0x00ffffff, 0xff123456 | 0, 0xff123456 | 0]);
  expect(Array.from(pixels.slice(0, 8))).toEqual([18, 52, 86, 255, 255, 255, 255, 0]);
  expect(logoPalette(pixels)).toEqual(webPalette(pixels));
  expect(logoPalette(pixels).colors).toEqual(["#123456"]);
  expect(coverScore(pixels, 2, 1)).toBe(webScore(pixels, 2, 1));
});
it("deja el menú a la vista si la repostería no eligió una portada", () => {
  for (const theme of ["miel", "lino", "ebano"] as const) {
    for (const desktop of [false, true]) {
      const bakery = { ...shop, theme };
      expect(design(bakery, desktop)).toMatchObject({ compact: true, title: "Menú" });
      expect(design({ ...bakery, profile: { ...shop.profile, cover: "foto" } }, desktop)).toMatchObject({
        compact: false,
        cover: "foto",
      });
    }
  }
  expect(design({ ...shop, theme: "brasa" }, false)).toMatchObject({ compact: false, title: "La carta" });
});
it("encuentra las mismas palabras con y sin tildes", () => {
  expect(searchTerm("  PORCIÓN de limón ")).toBe("porcion de limon");
});
it("Lino pone la foto a un lado solo en el diseño automático", () => {
  const lino = { ...shop, theme: "lino" as const };
  expect(design(lino, false)).toMatchObject({ sidePhoto: 0.38, columns: 1 });
  expect(design(lino, true)).toMatchObject({ sidePhoto: 0.43, columns: 2 });
  const custom = { ...lino, profile: { ...lino.profile, mobile: "grid" as const, desktop: "list" as const } };
  expect(design(custom, false)).toMatchObject({ sidePhoto: 0, columns: 2 });
  expect(design(custom, true)).toMatchObject({ sidePhoto: 0, list: true });
});
it("Ébano muestra fotos cuadradas en móvil y arcos más anchos en escritorio", () => {
  const ebony = { ...shop, theme: "ebano" as const };
  expect(design(ebony, false)).toMatchObject({ columns: 2, photoRatio: 1 });
  expect(design(ebony, true)).toMatchObject({ columns: 3, photoRatio: 1.12 });
});
it("destaca el primer producto con foto salvo que haya portada propia o menú de repostería", () => {
  const products = [
    { id: "sin", pictured: false },
    { id: "con", pictured: true },
  ];
  expect(featuredItem(products, undefined, false)?.id).toBe("con");
  expect(featuredItem(products.slice(0, 1), undefined, false)?.id).toBe("sin");
  expect(featuredItem([], undefined, false)).toBeUndefined();
  expect(featuredItem(products, "propia", false)).toBeUndefined();
  expect(featuredItem(products, undefined, true)).toBeUndefined();
});
it("ajusta el número de columnas de escritorio al diseño y respeta las elecciones manuales", () => {
  for (const { id } of themes) {
    const page = { ...shop, theme: id };
    expect(design(page, true).columns).toBe(
      ["bosque", "estudio"].includes(id) ? 1 : ["lino", "brasa"].includes(id) ? 2 : 3,
    );
    for (const desktop of ["list", "grid"] as const) {
      expect(design({ ...page, profile: { ...shop.profile, desktop } }, true).columns).toBe(
        desktop === "list" ? 1 : 4,
      );
    }
  }
});
