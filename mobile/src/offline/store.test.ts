import { beforeEach, describe, expect, it, vi } from "vitest";

// El celular se reemplaza por un mapa y el servidor por respuestas controladas.
const disk = new Map<string, string>();
const responses: { resolve: (value: unknown) => void; reject: (error: unknown) => void; path: string }[] = [];

vi.mock("./files", () => ({
  cashFiles: (id: string) => [...disk.keys()].filter(key => key.startsWith(id + "/")).map(key => key.slice(id.length + 1)),
  readText: async (userId: string, name: string) => disk.get(`${userId}/${name}`) ?? null,
  writeText: async (userId: string, name: string, value: string | null) => {
    if (value === null) disk.delete(`${userId}/${name}`);
    else disk.set(`${userId}/${name}`, value);
  },
  clearUser: async (userId: string) => {
    for (const key of [...disk.keys()]) if (key.startsWith(`${userId}/`)) disk.delete(key);
  },
}));

vi.mock("../api", () => {
  class ApiError extends Error {
    constructor(
      message: string,
      public status: number,
      public code?: string,
    ) {
      super(message);
    }
  }
  return {
    ApiError,
    api: (path: string) => new Promise((resolve, reject) => responses.push({ resolve, reject, path })),
  };
});

const { ApiError } = await import("../api");
const { forgetOfflineData, loadWithCopy, peekCopy, prefetch } = await import("./store");

const session = (id: string) => ({
  token: "t",
  role: "user" as const,
  sessionId: "s",
  expiresAt: 0,
  user: { id, name: "Ana" },
});
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("datos al instante", () => {
  beforeEach(() => {
    responses.length = 0;
  });

  it("dibuja la copia guardada mientras llega la respuesta, y la respuesta la reemplaza", async () => {
    disk.set("u1/group-a", JSON.stringify({ savedAt: 5, data: { total: 1 } }));
    const seen: unknown[] = [];
    const loading = loadWithCopy<{ total: number }>("member/groups/a", session("u1"), "group-a", (copy) =>
      seen.push(copy.data),
    );
    await tick();
    expect(seen).toEqual([{ total: 1 }]);
    responses[0].resolve({ total: 2 });
    await expect(loading).resolves.toEqual({ data: { total: 2 }, savedAt: null });
    expect(peekCopy("u1", "group-a")?.data).toEqual({ total: 2 });
  });

  it("una copia que llega tarde nunca tapa la respuesta nueva", async () => {
    disk.set("u2/groups", JSON.stringify({ savedAt: 5, data: ["viejo"] }));
    // Como las pantallas: la copia solo llena lo que todavía está vacío.
    let shown: unknown = null;
    const loading = loadWithCopy("groups", session("u2"), "groups", (copy) => (shown = shown ?? copy.data));
    responses[0].resolve(["nuevo"]);
    shown = (await loading).data;
    await tick();
    await tick();
    expect(shown).toEqual(["nuevo"]);
  });

  it("la pantalla usa la misma petición que la precarga, sin pedir dos veces", async () => {
    prefetch("member/groups/b", session("u3"), "group-b");
    const loading = loadWithCopy("member/groups/b", session("u3"), "group-b");
    expect(responses).toHaveLength(1);
    responses[0].resolve({ ok: true });
    await expect(loading).resolves.toEqual({ data: { ok: true }, savedAt: null });
  });

  it("sin internet se queda la copia, con la hora en que se guardó", async () => {
    disk.set("u4/personal-2026-12", JSON.stringify({ savedAt: 7, data: { saldo: 3 } }));
    const loading = loadWithCopy("personal?month=2026-12", session("u4"), "personal-2026-12");
    responses[0].reject(new ApiError("sin conexión", 0));
    await expect(loading).resolves.toEqual({ savedAt: 7, data: { saldo: 3 } });
  });

  it("al desvincular la cuenta se borra también la copia en memoria", async () => {
    const loading = loadWithCopy("profile", session("u5"), "profile");
    responses[0].resolve({ view: 1 });
    await loading;
    expect(peekCopy("u5", "profile")).not.toBeNull();
    await forgetOfflineData("u5");
    expect(peekCopy("u5", "profile")).toBeNull();
    expect(disk.has("u5/profile")).toBe(false);
  });
});

it("renueva al vencer la ventana de navegación y permite forzar la lectura", async () => {
  const s = session("window");
  const read = (reuse = true) => loadWithCopy("member/panel", s, "groups", undefined, reuse);
  const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
  try {
    let p = read();
    responses.at(-1)!.resolve(1);
    await p;
    clock.mockReturnValue(10999);
    expect((await read()).data).toBe(1);
    clock.mockReturnValue(11000);
    p = read();
    responses.at(-1)!.resolve(2);
    expect((await p).data).toBe(2);
    p = read(false);
    responses.at(-1)!.resolve(3);
    expect((await p).data).toBe(3);
    const offline = await loadWithCopy("member/panel", { ...s, offline: true }, "groups", undefined, true);
    expect(offline).toEqual({ data: 3, savedAt: 11000 });
  } finally {
    clock.mockRestore();
  }
});

it("un cambio o una sesión distinta requiere una respuesta nueva", async () => {
  const { invalidateRecentReads } = await import("./freshness");
  const s = session("changed");
  const read = (sessionId: string) => loadWithCopy("panel", { ...s, sessionId }, "groups", undefined, true);
  const old = read("a");
  invalidateRecentReads();
  const current = read("a");
  responses.at(-1)!.resolve(2);
  await current;
  responses.at(-2)!.resolve(1);
  expect((await old).data).toBe(2);
  expect(peekCopy(s.user.id, "groups")?.data).toBe(2);
  const other = read("b");
  responses.at(-1)!.resolve(3);
  expect((await other).data).toBe(3);
  invalidateRecentReads();
  const changed = read("b");
  responses.at(-1)!.resolve(4);
  expect((await changed).data).toBe(4);
});

it("desvincular impide que una petición pendiente vuelva a guardar datos", async () => {
  const s = session("forgotten");
  const p = loadWithCopy("panel", s, "groups");
  await forgetOfflineData(s.user.id);
  responses.at(-1)!.resolve(1);
  await expect(p).rejects.toMatchObject({ code: "READ_SUPERSEDED" });
  expect(peekCopy(s.user.id, "groups")).toBeNull();
  expect(disk.has("forgotten/groups")).toBe(false);
});

it("descarta la copia de una ruta rechazada", async () => {
  const s = session("denied");
  const p = loadWithCopy("panel", s, "groups");
  responses.at(-1)!.resolve(1);
  await p;
  const denied = loadWithCopy("panel", s, "groups");
  responses.at(-1)!.reject(new ApiError("denegado", 403));
  await expect(denied).rejects.toMatchObject({ status: 403 });
  expect(peekCopy(s.user.id, "groups")).toBeNull();
  expect(disk.has("denied/groups")).toBe(false);
});

describe("envíos de finanzas personales", () => {
  const body = (requestId: string) => ({
    requestId, kind: "expense" as const, description: "Bus", amount: 1, occurredOn: "2026-12-20",
  });
  beforeEach(() => { responses.length = 0; });

  it("comparte el envío solo entre llamadas del mismo titular y conserva altas concurrentes", async () => {
    const { enqueueMovement, sendQueued, loadQueue } = await import("./store");
    await Promise.all([enqueueMovement("a1", body("a")), enqueueMovement("b1", body("b"))]);
    const first = sendQueued(session("a1"));
    expect(sendQueued(session("a1"))).toBe(first);
    const second = sendQueued(session("b1"));
    await tick();
    expect(responses).toHaveLength(2);
    responses[1].resolve({});
    expect(await second).toBe(1);
    await Promise.all([enqueueMovement("a1", body("c")), enqueueMovement("a1", body("d"))]);
    responses[0].resolve({});
    expect(await first).toBe(1);
    expect((await loadQueue("a1")).map(i => i.id)).toEqual(["c", "d"]);
    expect(await loadQueue("b1")).toEqual([]);
  });

  it("conserva la clave tras el corte, muestra el rechazo y no restaura un descarte", async () => {
    const { enqueueMovement, sendQueued, loadQueue, removeQueued } = await import("./store");
    const user = session("c1");
    await enqueueMovement("c1", body("x"));
    const first = sendQueued(user);
    await tick();
    responses[0].reject(new ApiError("corte", 0));
    expect(await first).toBe(0);
    expect((await loadQueue("c1"))[0].body.requestId).toBe("x");
    const retry = sendQueued(user);
    await tick();
    responses[1].reject(new ApiError("rechazo", 400));
    await retry;
    expect((await loadQueue("c1"))[0].error).toBe("rechazo");
    await enqueueMovement("c1", body("y"));
    const last = sendQueued(user);
    await tick();
    await removeQueued("c1", "x");
    responses[2].resolve({});
    await last;
    expect(await loadQueue("c1")).toEqual([]);
  });
});

it("al revocar un grupo quita las fichas del disco y descarta respuestas tardías solo de su Caja", async () => {
  const { forgetCash, saveCopy } = await import("./store");
  const s = session("roles");
  const key = "cash-sol-aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  disk.set("roles/" + key, "copia anterior");
  await saveCopy("roles", "cash-sol", 1);
  await saveCopy("roles", "cash-sol-dos", 2);
  await saveCopy("otro", "cash-sol", 3);
  const read = loadWithCopy("manage/groups/sol/cash", s, "cash-sol");
  await forgetCash("roles", "sol");
  responses.at(-1)!.resolve(4);
  await expect(read).rejects.toMatchObject({ code: "READ_SUPERSEDED" });
  expect(peekCopy("roles", "cash-sol")).toBeNull();
  expect(disk.has("roles/" + key)).toBe(false);
  expect(peekCopy("roles", "cash-sol-dos")?.data).toBe(2);
  expect(peekCopy("otro", "cash-sol")?.data).toBe(3);
});

it("al anular no recupera el saldo anterior si falla la nueva consulta de Caja", async () => {
  const { forgetCash, saveCopy } = await import("./store");
  const s = session("anulacion");
  const path = "manage/groups/sol/cash";
  await saveCopy(s.user.id, "cash-sol", { balance: 10 });
  await forgetCash(s.user.id, "sol");
  const old = vi.fn();
  const update = loadWithCopy(path, s, "cash-sol", old);
  responses.at(-1)!.reject(new ApiError("Sin red", 0));
  await expect(update).rejects.toMatchObject({ status: 0 });
  expect(old).not.toHaveBeenCalled();
  const retry = loadWithCopy(path, s, "cash-sol");
  responses.at(-1)!.resolve({ balance: 0 });
  await expect(retry).resolves.toEqual({ data: { balance: 0 }, savedAt: null });
});

it("Caja comparte la precarga en curso y solo autoriza la copia reciente de la sesión actual", async () => {
  const { recentCopy } = await import("./store");
  const { invalidateRecentReads } = await import("./freshness");
  const user = session("cash-visit");
  const path = "manage/groups/sol/cash";
  const key = "cash-sol";
  const read = () => loadWithCopy(path, user, key, undefined, true);
  const start = responses.length;
  const warm = read();
  const open = read();
  expect(responses).toHaveLength(start + 1);
  expect(recentCopy(path, user, key)).toBeUndefined();
  responses[start].resolve({ balance: 123 });
  await Promise.all([warm, open]);
  expect(recentCopy(path, user, key)?.data).toEqual({ balance: 123 });
  expect((await read()).savedAt).toBeNull();
  expect(responses).toHaveLength(start + 1);
  expect(recentCopy(path, { ...user, sessionId: "other" }, key)).toBeUndefined();
  expect(recentCopy(path, { ...user, offline: true }, key)).toBeUndefined();
  invalidateRecentReads();
  expect(recentCopy(path, user, key)).toBeUndefined();
  const after = read();
  responses[start + 1].resolve({ balance: 100 });
  expect((await after).data).toEqual({ balance: 100 });
});
