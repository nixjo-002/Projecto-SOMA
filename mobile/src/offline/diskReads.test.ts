import { expect, it, vi } from "vitest";
import { readText } from "./files";
import { ApiError } from "../api";
import { forgetOfflineData, loadWithCopy, peekCopy, readCopy } from "./store";

vi.mock("./files", () => ({ readText: vi.fn(), writeText: async () => {}, clearUser: async () => {} }));
vi.mock("../api", async (original) => ({
  ...await original<typeof import("../api")>(),
  api: async () => { throw new ApiError("Denegado", 403); },
}));

it("diez vistas simultáneas leen y procesan una sola copia por cuenta y mes", async () => {
  const read = vi.mocked(readText).mockReset().mockResolvedValue('{"savedAt":1,"data":{"saldo":5}}');
  const copies = await Promise.all(Array.from({ length: 10 }, () => readCopy("a", "personal-2026-12")));
  expect(read).toHaveBeenCalledTimes(1);
  expect(copies[0]?.data).toEqual({ saldo: 5 });
  expect(copies.every(copy => copy === copies[0])).toBe(true);
});

it.each(["desvincular", "403"])("una lectura local tardía no restaura el saldo tras %s", async (id) => {
  let finish!: (text: string) => void;
  vi.mocked(readText).mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve; }));
  const copy = readCopy(id, "groups");
  if (id === "403") {
    const session = { user: { id, name: "Ana" }, token: "t", role: "user" as const, sessionId: "s", expiresAt: 0 };
    await expect(loadWithCopy("member/panel", session, "groups")).rejects.toMatchObject({ status: 403 });
  } else await forgetOfflineData(id);
  finish('{"savedAt":1,"data":10}');
  expect(await copy).toBeNull();
  expect(peekCopy(id, "groups")).toBeNull();
});
