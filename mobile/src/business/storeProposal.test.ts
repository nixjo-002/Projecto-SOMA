import { expect, it } from "vitest";
import { editor } from "./catalog";
import { readPhotoScore, readPalette, type PreviewInput } from "./draftShop";
import { composeStore, suggestStyle, proposal } from "./storeProposal";

const input: PreviewInput = {
  name: "La esquina",
  ids: ["a"],
  products: ["Pan de yuca", "Anillos"].map((name, i) => ({
    name,
    id: i ? "b" : "a",
    family: String(i),
    recipe: "r",
    portions: 1,
    packaging: 0,
    revision: 1,
    pictured: true,
    price: 150,
  })),
  theme: "bosque",
  accent: "#abcdef",
  intro: "Mi presentación",
  logo: "logo",
  draft: editor(null),
  categories: {},
  focus: "",
};
it("suggests three distinct styles using only the selected products", () => {
  expect(suggestStyle(input)).toMatchObject({ theme: "miel", options: ["miel", "bosque", "lino"] });
  expect(suggestStyle({ ...input, ids: ["b"] }).theme).toBe("ebano");
  expect(suggestStyle({ ...input, ids: [], name: "Papelería" }).theme).toBe("tinta");
  expect(suggestStyle({ ...input, ids: [], name: "Pantallas" }).theme).toBe("bosque");
});
it("keeps existing copy, cover and web prices and leaves the original draft untouched", () => {
  const draft = editor(null);
  draft.profile.cover = "cover";
  draft.lines.a = { price: "1.20", description: "Especial", hiddenPhoto: false };
  const before = JSON.stringify(draft);
  const palette = { colors: ["#ffcc00"], background: "dark" as const };
  const next = proposal({ ...input, draft }, "miel", palette);
  expect(next).toMatchObject({
    accent: "#ffcc00",
    intro: input.intro,
    draft: { profile: { cover: "cover", logoBackground: "dark", titleFont: "serif" }, lines: draft.lines },
  });
  expect(JSON.stringify(draft)).toBe(before);
  expect(proposal(input, "lino", palette, "").accent).toBe("");
  expect(proposal(input, "lino").accent).toBe(input.accent);
});
it("accepts only bounded palettes for the current logo and preview origin", () => {
  const url = "https://local.test/catalogo/borrador";
  const msg = JSON.stringify({ kind: "palette", revision: 2, colors: ["#123abc"], background: "light" });
  expect(readPalette("https://local.test", url, msg, 2)?.colors).toEqual(["#123abc"]);
  expect(readPalette(url, url, msg, 1)).toBeUndefined();
  expect(readPalette("https://foreign.test", url, msg, 2)).toBeUndefined();
  expect(readPalette(url, url, msg.replace("#123abc", "red"), 2)).toBeUndefined();
  expect(readPalette(url, url, msg.replace("light", "blue"), 2)).toBeUndefined();
});

const setup = { preserveOrder: false, featured: true, scores: { a: 10, b: 80, c: 20, d: 15 } };
const catalog = {
  ...input,
  intro: "",
  ids: ["a", "b", "c", "d"],
  products: [
    ...input.products,
    ...["c", "d"].map((id) => ({ ...input.products[0], id, family: id, name: "Pan " + id })),
  ],
};
it("ranks visible photos, keeps manual overrides and proposes editable copy", () => {
  const auto = composeStore(catalog, setup);
  expect(auto.next.ids).toEqual(["b", "a", "c", "d"]);
  expect(auto.next.draft.profile.sections?.[0].refs).toEqual(["c", "d", "a"]);
  expect(auto.next.intro).toContain("Anillos");
  expect(auto.next.draft.profile.tagline).toBe("Panadería y repostería");
  const custom = composeStore(catalog, {
    ...setup,
    first: "c",
    intro: "Mi texto",
    tagline: "Mi frase",
    featured: false,
  });
  expect(custom.hero).toBe("c");
  expect(custom.next.intro).toBe("Mi texto");
  expect(custom.next.draft.profile.tagline).toBe("Mi frase");
  expect(custom.next.draft.profile.sections).toBeUndefined();
  expect(catalog.ids[0]).toBe("a");
});
it("excludes hidden photos, ranks replacement images and shows one variant per group", () => {
  const draft = editor(null);
  const line = { price: "", description: "", hiddenPhoto: false };
  draft.lines.b = { ...line, hiddenPhoto: true };
  draft.lines.d = { ...line, image: "media", variantGroup: "Pan" };
  draft.lines.c = { ...line, variantGroup: "pan " };
  const result = composeStore({ ...catalog, draft }, { ...setup, scores: { ...setup.scores, media: 55 } });
  expect(result.hero).toBe("d");
  expect(result.visible).not.toContain("b");
  expect(result.refs).toEqual(["a"]);
  expect(result.next.draft.profile.sections).toBeUndefined();
});
it("keeps existing order, custom cover, copy and sections", () => {
  const draft = editor(null);
  draft.profile.mobileCover = "mobile";
  draft.profile.tagline = "Nuestra tienda";
  draft.profile.sections = [{ kind: "banner", title: "", text: "", refs: ["existing"] }];
  const saved = composeStore({ ...input, draft }, setup);
  expect(saved.next.ids).toEqual(input.ids);
  expect(saved.next.intro).toBe(input.intro);
  expect(saved.next.draft.profile).toEqual(draft.profile);
  expect(composeStore(input, { ...setup, preserveOrder: true }).hero).toBe("a");
});
it("limits cover scores to selected images and the local preview", () => {
  const url = "https://local.test/catalogo/borrador";
  const msg = JSON.stringify({ kind: "score", id: "a", score: 30 });
  expect(readPhotoScore(url, url, msg, input)?.score).toBe(30);
  expect(readPhotoScore(url, url, msg, { ...input, ids: ["b"] })).toBeUndefined();
  expect(readPhotoScore(url, url, msg.replace("30", "101"), input)).toBeUndefined();
  expect(readPhotoScore("https://foreign.test", url, msg, input)).toBeUndefined();
});

it("evita presentar dos veces la misma galleta por su formato de venta", () => {
  const names = ["Galletas con chispas · unidad", "Galletas con chispas · caja de 6", "Brownies · unidad"];
  const products = names.map((name, i) => ({ ...input.products[0], id: String(i), name }));
  const { next } = composeStore({ ...input, intro: "", products, ids: ["0","1","2"] },
    { scores: {}, featured: false, preserveOrder: true });
  expect(next.intro).toContain("Galletas con chispas y Brownies.");
  expect(next.ids).toHaveLength(3);
});
