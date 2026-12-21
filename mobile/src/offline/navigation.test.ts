import { expect, it, vi } from "vitest";
import { loadWithCopy } from "./store";
import { api } from "../api";

vi.mock("./files", () => ({ readText: async () => null, writeText: async () => {} }));
vi.mock("../api", () => ({ api: vi.fn() }));

it.each([1, 10, 60])("abre el panel y visita dos veces cada uno de %i grupos", async (n) => {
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

it("conserva el mes elegido aunque el anterior termine después y permite actualizar a mano", async () => {
  const { loadPersonalMonth } = await import("../member/personalRequest");
  const { invalidateRecentReads } = await import("./freshness");
  const session = {
    sessionId: "months", token: "t", role: "user" as const, expiresAt: 0,
    user: { id: "months", name: "Demo" },
  };
  const display = vi.fn();
  let finish!: (value: unknown) => void;
  const apiMock = vi.mocked(api).mockReset()
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue({ month: "2026-12", balance: 40 });
  let selected = "2026-11";
  const open = (month: string, manual = false) =>
    loadPersonalMonth(session, month, manual, () => selected === month, display);
  const november = open(selected);
  selected = "2026-12";
  await open(selected);
  finish({ month: "2026-11", balance: 20 });
  await november;
  expect(display).toHaveBeenCalledExactlyOnceWith({ month: "2026-12", balance: 40 }, null);
  await open(selected);
  expect(apiMock).toHaveBeenCalledTimes(2);
  await open(selected, true);
  expect(apiMock).toHaveBeenCalledTimes(3);
  invalidateRecentReads();
  await open(selected);
  expect(apiMock).toHaveBeenCalledTimes(4);
});
