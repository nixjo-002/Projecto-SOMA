import { expect, it } from "vitest";
import { editor } from "./catalog";
import { readPalette, type PreviewInput } from "./draftShop";
import { suggestStyle, proposal } from "./storeProposal";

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
