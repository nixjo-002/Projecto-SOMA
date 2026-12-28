import { it, expect } from "vitest";
import { previewFocus, type Snapshot } from "./previewFocus";
const base: Snapshot = {
  desktop: false,
  focus: "",
  live: "design",
  shop: { name: "Pan", intro: "", logo: "", accent: "", theme: "miel", closed: [], version: 1, items: [] },
};
it("enfoca el elemento afectado sin perder el desplazamiento en actualizaciones idénticas", () => {
  expect(previewFocus(base)).toBe("top");
  expect(previewFocus({ ...base }, base)).toBeUndefined();
  for (const [shop, anchor] of [
    [{ accent: "#123456" }, "action"],
    [{ profile: { titleFont: "sans" } }, "copy"],
    [{ profile: { cover: "foto" } }, "cover"],
    [{ profile: { mobile: "grid" } }, "catalogo"],
    [{ profile: { location: "Quito" } }, "info"],
    [{ profile: { logoStyle: "wide" } }, "mast"],
  ] as const)
    expect(previewFocus({ ...base, shop: { ...base.shop, ...shop } }, base)).toBe(anchor);
  expect(previewFocus({ ...base, logoRevision: 2 }, { ...base, logoRevision: 1 })).toBe("mast");
});
it("distingue la edición en vivo de la navegación del cliente", () => {
  expect(previewFocus({ ...base, live: "cover" })).toBe("cover");
  expect(previewFocus({ ...base, live: "product", focus: "a" })).toBe("item-a");
  const full = { ...base, live: undefined, focus: "a" };
  expect(previewFocus({ ...full, shop: { ...full.shop, name: "Otra" } }, full)).toBeUndefined();
});

it("mantiene la ficha a la vista al aplicar un precio y deja navegar después", () => {
  const first = {
    ...base,
    live: "product" as const,
    focus: "a",
    shop: { ...base.shop, items: [{ id: "a", name: "Pan", category: "", price: 150, pictured: false }] },
  };
  const changed = { ...first, shop: { ...first.shop, items: [{ ...first.shop.items[0], price: 175 }] } };
  expect(previewFocus(changed, first)).toBe("item-a");
  expect(previewFocus(changed, changed)).toBeUndefined();
});
it("ubica la sección modificada en vez de la primera", () => {
  const block = { kind: "banner" as const, title: "Tardes de café", refs: ["a"], text: "" };
  const first = {
    ...base,
    live: "sections" as const,
    shop: { ...base.shop, profile: { sections: [block, block] } },
  };
  const changed = {
    ...first,
    shop: { ...first.shop, profile: { sections: [block, { ...block, title: "Desayunos" }] } },
  };
  expect(previewFocus(changed, first)).toBe("section-1");
  expect(previewFocus(changed, changed)).toBeUndefined();
});
