import { it, expect, vi, beforeEach } from "vitest";
import { editor, logoSource, type Catalog } from "./catalog";
import { loadStoreDraft, storeDraft, type StoreDraft } from "./storeDraft";

const disk = new Map<string, string>();
vi.mock("../offline/files", () => ({
  readText: async (user: string, key: string) => disk.get(user + "/" + key),
  writeText: async (user: string, key: string, data: string | null) => {
    if (data === null) disk.delete(user + "/" + key);
    else disk.set(user + "/" + key, data);
  },
}));
beforeEach(() => disk.clear());
const draft: StoreDraft = {
  version: 0,
  draft: editor(null),
  ids: ["cake", "bread"],
  theme: "miel",
  intro: "Por encargo",
  slug: "mi-pan",
  accent: "#345678",
  logo: "UklGRabc",
  categories: { cake: "Tortas" },
  closed: ["2090-12-31"],
  images: { x: "foto" },
};

it("retoma una página privada solo en la cuenta y negocio que la editaron", async () => {
  await storeDraft("a", "uno", draft);
  expect((await loadStoreDraft("a", "uno", null)).restored).toEqual(draft);
  expect(await loadStoreDraft("b", "uno", null)).toEqual({});
  expect(await loadStoreDraft("a", "dos", null)).toEqual({});
  await storeDraft("a", "uno", null);
  expect(await loadStoreDraft("a", "uno", null)).toEqual({});
});
it("no reemplaza una publicación más reciente con un borrador obsoleto", async () => {
  await storeDraft("a", "uno", draft);
  const result = await loadStoreDraft("a", "uno", { version: 1 } as Catalog);
  expect(result.warning).toBeTruthy();
  expect(result.restored).toBeUndefined();
});
it("reconoce los logos WebP del panel y permite retirarlos", () => {
  expect(logoSource(draft.logo)).toBe("data:image/webp;base64,UklGRabc");
  expect(logoSource("", draft.logo)).toBe("");
});
