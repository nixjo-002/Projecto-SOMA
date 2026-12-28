// Copia de mobile/src/business/catalogPosts.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it, vi } from "vitest";
import { publicationPath, loadPosts, matchesPost, type Publication } from "./catalogPosts";

const post: Publication = {
  key: "a",
  title: "Pan",
  kind: "offer",
  lead: "$2",
  detail: "Hoy",
  path: "?post=a",
};
it("bloquea el envío de una publicación retirada o con datos distintos", () => {
  expect(matchesPost(post, [{ ...post }])).toBe(true);
  expect(matchesPost(post, [])).toBe(false);
  for (const key of Object.keys(post)) expect(matchesPost(post, [{ ...post, [key]: "cambio" }])).toBe(false);
});
it("exige la versión guardada antes de compartir", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ version: 2, posts: [post] }));
  try {
    await expect(loadPosts("http://localhost", 1)).rejects.toThrow();
    expect(await loadPosts("http://localhost", 2)).toEqual([post]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("mantiene el destino del QR al comunicar una plantilla", () => {
  expect(publicationPath("?post=a#item-a", "craft")).toBe("?post=a&template=craft#item-a");
  expect(publicationPath("?post=news", "food")).toBe("?post=news&template=food");
  expect(publicationPath("?post=a#item-a", "general")).toBe("?post=a#item-a");
});
