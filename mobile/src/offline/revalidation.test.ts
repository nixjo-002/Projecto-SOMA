import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api";
import { loadWithCopy, peekCopy } from "./store";
import { writeText } from "./files";

vi.mock("./files", () => ({ readText: async () => null, writeText: vi.fn(async () => {}) }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const session = (id: string) => ({
  sessionId: id, token: "test", role: "user" as const, expiresAt: 0, user: { id, name: "Demo" },
});
const tag = 'W/"version1"';
const balance = (value: number) => Response.json({ value }, { headers: { ETag: tag } });
const unchanged = () => new Response(null, { status: 304, headers: { ETag: tag } });

it("un 304 conserva los datos sin volver a escribir el archivo y una sesión nueva pide el cuerpo", async () => {
  const s = session("same");
  const fetch = vi.fn().mockResolvedValueOnce(balance(40)).mockResolvedValueOnce(unchanged()).mockResolvedValueOnce(balance(20));
  vi.stubGlobal("fetch", fetch);
  const first = await loadWithCopy("member/panel", s, "groups");
  const next = await loadWithCopy("member/panel", s, "groups");
  expect(next.data).toBe(first.data);
  expect(fetch.mock.calls[1][1].headers["If-None-Match"]).toBe(tag);
  expect(writeText).toHaveBeenCalledTimes(1);
  const other = await loadWithCopy("member/panel", { ...s, sessionId: "new" }, "groups");
  expect(fetch.mock.calls[2][1].headers["If-None-Match"]).toBeUndefined();
  expect(other.data).toEqual({ value: 20 });
});

it("no acepta una confirmación sin copia ni oculta la revocación de acceso", async () => {
  const s = session("revoked");
  const fetch = vi.fn().mockResolvedValueOnce(unchanged()).mockResolvedValueOnce(balance(20))
    .mockResolvedValueOnce(Response.json({ message: "Sin permiso" }, { status: 403 }));
  vi.stubGlobal("fetch", fetch);
  const load = () => loadWithCopy("member/panel", s, "groups");
  await expect(load()).rejects.toMatchObject({ status: 502 });
  await load();
  await expect(load()).rejects.toMatchObject({ status: 403 });
  expect(peekCopy(s.user.id, "groups")).toBeNull();
});

it.each([200, 409])("actualiza una lectura en vuelo si el pago devuelve %i, sin repetir el pago", async (status) => {
  const s = session("cash" + status);
  let finish!: (r: Response) => void;
  const fetch = vi.fn().mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(Response.json({ message: "Cambio" }, { status }))
    .mockResolvedValueOnce(balance(0));
  vi.stubGlobal("fetch", fetch);
  const loading = loadWithCopy("manage/groups/a/cash", s, "cash");
  const payment = api("manage/groups/a/payment/1", s, { total: 40 });
  if (status === 409) await expect(payment).rejects.toMatchObject({ status });
  else await payment;
  finish(balance(40));
  expect((await loading).data).toEqual({ value: 0 });
  expect(peekCopy(s.user.id, "cash")?.data).toEqual({ value: 0 });
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(["GET", "POST", "GET"]);
  expect(writeText).toHaveBeenCalledTimes(1);
});

it("si un segundo cambio alcanza el reintento, avisa sin guardar el saldo ni entrar en bucle", async () => {
  const s = session("frequent");
  const { invalidateRecentReads } = await import("./freshness");
  const fetch = vi.fn().mockImplementation(async () => {
    invalidateRecentReads();
    return balance(40);
  });
  vi.stubGlobal("fetch", fetch);
  await expect(loadWithCopy("member/panel", s, "groups")).rejects.toMatchObject({ status: 409 });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(writeText).not.toHaveBeenCalled();
  expect(peekCopy(s.user.id, "groups")).toBeNull();
});
