import { expect, it, vi } from "vitest";
import { invalidateRecentReads } from "../offline/freshness";
import { groupPages } from "./groupPages";

const session = {
  user: { id: "demo", name: "Demo" },
  role: "user" as const,
  sessionId: "demo",
  token: "",
  expiresAt: 0,
};

it.each([1, 10])("comparte dos lecturas por grupo al recorrer %i grupos", async (count) => {
  const fetch = vi.fn(async () => ({ total: 10 }));
  for (let i = 0; i < count; i++) {
    const pages = groupPages();
    for (const page of ["closing", "participation"]) {
      const path = page + "/" + i;
      const load = () => pages.read(path, session, 0, fetch);
      await Promise.all([load(), load()]);
      expect(pages.peek(path, session, 0)?.data).toEqual({ total: 10 });
      await load();
    }
  }
  expect(fetch).toHaveBeenCalledTimes(count * 2);
});

it("descarta resultados al refrescar, escribir, desconectar o cambiar sesión", async () => {
  const pages = groupPages();
  const load = () => pages.read("a", session, 0, async () => 1);
  await load();
  expect(pages.peek("a", session, 1)).toBeUndefined();
  expect(pages.peek("a", { ...session, offline: true }, 0)).toBeUndefined();
  expect(pages.peek("a", { ...session, sessionId: "b" }, 0)).toBeUndefined();
  invalidateRecentReads();
  expect(pages.peek("a", session, 0)).toBeUndefined();
  await load();
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10000);
  try {
    expect(pages.peek("a", session, 0)).toBeUndefined();
  } finally {
    clock.mockRestore();
  }
});

it("una respuesta tardía no pisa el refresco y un error permite reintentar", async () => {
  const pages = groupPages();
  let resolve!: (n: number) => void;
  const late = pages.read(
    "a",
    session,
    0,
    () =>
      new Promise<number>((done) => {
        resolve = done;
      }),
  );
  await pages.read("a", session, 1, async () => 2);
  resolve(1);
  await late;
  expect(pages.peek("a", session, 1)?.data).toBe(2);
  await expect(
    pages.read("a", session, 2, async () => {
      throw new Error("sin datos");
    }),
  ).rejects.toThrow("sin datos");
  expect(await pages.read("a", session, 2, async () => 3)).toBe(3);
});
