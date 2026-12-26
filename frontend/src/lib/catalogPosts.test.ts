import { expect, it } from "vitest";
import { posts, postPath, posterTemplate } from "../app/catalogo/[code]/publicaciones/posts";
import type { Shop } from "../app/catalogo/[code]/Store";
const shop: Shop = {
  name: "Sol",
  version: 2,
  theme: "miel",
  accent: "",
  logo: "",
  closed: [],
  intro: "",
  items: [
    { id: "a", name: "Pan", price: 105, pictured: true, category: "Panadería" },
    { id: "b", name: "Miel", price: 205, pictured: false, category: "" },
  ],
};
const offer = { percent: 10, end: "2026-12-29", products: ["a", "b"] };
it("redondea cada precio del combo y no anuncia el descuento en productos sueltos", () => {
  const rows = posts({ ...shop, offer: { ...offer, kind: "combo" } });
  expect(rows.map((r) => r.lead)).toEqual(["$1.05", "$2.05", "$2.80 · 10 % en combo"]);
  expect(rows[2].detail).toContain("Una unidad de cada producto");
  expect(postPath(rows[2])).toBe("?post=combo#oferta");
});
it("diferencia cupones y rebajas automáticas, sin revelar claves", () => {
  const coupon = posts({ ...shop, offer: { ...offer, kind: "coupon" } });
  expect(coupon[0].lead).toBe("$1.05");
  expect(coupon[1].lead).toBe("$0.95 · 10 % con cupón");
  const sale = posts({ ...shop, offer: { ...offer, kind: "auto" } });
  expect(sale[0].lead).toBe("$0.95");
  expect(sale[1].lead).toBe(sale[0].lead + " · 10 % de descuento");
  const example = posts({
    ...shop,
    items: [{ ...shop.items[0], price: 250 }],
    offer: { ...offer, products: ["a"], percent: 20, kind: "auto" },
  });
  expect(example.map((row) => row.lead)).toEqual(["$2.00", "$2.00 · 20 % de descuento"]);
  expect(sale[1].detail).toContain("29/12/2026");
  expect(postPath(sale[0])).toBe("?post=a#item-a");
});
it("solo usa fotos visibles y novedades con texto", () => {
  const rows = posts({
    ...shop,
    profile: {
      announcement: "Hoy abrimos",
      cardImage: "cover",
      sections: [{ kind: "banner", title: "Especial", text: "Sal de mar", refs: ["banner"] }],
    },
  });
  expect(rows.map((row) => row.photo)).toEqual(["a", undefined, "cover", "banner"]);
  expect(postPath(rows[3])).toBe("?post=banner-0#section-0");
  expect(posts(shop).every((row) => row.kind === "product")).toBe(true);
});

it("conserva la plantilla antes del ancla y descarta nombres desconocidos", () => {
  const item = posts(shop)[0];
  expect(postPath(item, posterTemplate("fashion"))).toBe("?post=a&template=fashion#item-a");
  for (const value of ["__proto__", ["craft"], "other", null]) {
    expect(postPath(item, posterTemplate(value))).toBe("?post=a#item-a");
  }
});
