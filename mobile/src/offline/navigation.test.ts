import { expect, it, vi } from "vitest";
import { loadWithCopy } from "./store";
import { api } from "../api";

vi.mock("./files", () => ({ readText: async () => null, writeText: async () => {} }));
vi.mock("../api", () => ({ api: vi.fn() }));

it.each([1, 10])("abre el panel y visita dos veces cada uno de %i grupos", async (n) => {
  const session = {
    sessionId: "s",
    token: "t",
    role: "user" as const,
    expiresAt: 0,
    user: { id: "demo" + n, name: "Demo" },
  };
  const groups = Array.from({ length: n }, (_, i) => ({ id: i, card: { due: { overdueTotal: 0 }, loans: [] } }));
  vi.mocked(api)
    .mockReset()
    .mockImplementation(async (path) => (path === "member/panel" ? groups : { id: path }));
  const panel = () => loadWithCopy("member/panel", session, "groups", undefined, true);
  const visit = (id: number) => loadWithCopy("member/groups/" + id, session, "group-" + id, undefined, true);
  await panel();
  expect(api).toHaveBeenCalledTimes(1);
  for (let pass = 0; pass < 2; pass++) {
    for (const group of groups) {
      await visit(group.id);
      await panel();
    }
    expect(api).toHaveBeenCalledTimes(1 + n);
  }
});
