import { beforeEach, expect, it, vi } from "vitest";
import { api, type Session } from "../api";
import { invalidateRecentReads } from "../offline/freshness";
import { loadWithCopy, peekCopy, recentCopy } from "../offline/store";
import { adminLanding, createTabReads } from "./tabReads";

vi.mock("../api", () => ({ api: vi.fn() }));
vi.mock("../offline/store", () => ({ loadWithCopy: vi.fn(), peekCopy: vi.fn(), recentCopy: vi.fn() }));

const session = { user: { id: "a" }, sessionId: "one" } as Session;
const reports = "manage/groups/sol/reports/summary";

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api).mockResolvedValue("respuesta");
});

it("entrega una sola vez las dos consultas de préstamos, aunque terminen antes de montar", async () => {
  const reads = createTabReads();
  reads.prepare("prestamos", "sol", session);
  expect(api).toHaveBeenCalledTimes(2);
  for (const suffix of ["requests", "list"]) {
    expect(await reads.read("manage/groups/sol/portfolio/" + suffix, session)).toBe("respuesta");
  }
  expect(api).toHaveBeenCalledTimes(2);
  await reads.read("manage/groups/sol/portfolio/list", session);
  expect(api).toHaveBeenCalledTimes(3);
});

it("descarta resultados entre grupos, sesiones, cambios de saldo y cambios de pestaña", () => {
  const reads = createTabReads();
  reads.prepare("reportes", "sol", session);
  expect(reads.take(reports.replace("sol", "luna"), session)).toBeUndefined();
  expect(reads.take(reports, { ...session, sessionId: "two" })).toBeUndefined();
  reads.prepare("reportes", "sol", session);
  invalidateRecentReads();
  expect(reads.take(reports, session)).toBeUndefined();
  reads.prepare("reportes", "sol", session);
  reads.prepare("config", "sol", session);
  expect(reads.take(reports, session)).toBeUndefined();
  reads.clear();
  expect(reads.take("manage/groups/sol/settings/summary", session)).toBeUndefined();
});

it("Caja sigue validando el saldo y conserva la lectura desde disco cuando falta memoria", async () => {
  const reads = createTabReads();
  reads.prepare("pagos", "sol", session);
  expect(loadWithCopy).not.toHaveBeenCalled();
  vi.mocked(peekCopy).mockReturnValue({ savedAt: 1, data: "anterior" });
  vi.mocked(loadWithCopy).mockResolvedValue({ savedAt: null, data: "actual" });
  reads.prepare("pagos", "sol", session);
  const path = "manage/groups/sol/cash";
  expect(loadWithCopy).toHaveBeenCalledWith(path, session, "cash-sol", undefined, true);
  expect(await reads.take(path, session)).toEqual({ savedAt: null, data: "actual" });
  expect(reads.take(path, session)).toBeUndefined();
  expect(api).not.toHaveBeenCalled();
});

it("entrega el error al panel y permite reintentar sin repetirlo", async () => {
  const reads = createTabReads();
  vi.mocked(api).mockRejectedValueOnce(new Error("sin acceso"));
  reads.prepare("overview", "sol", session);
  const path = "manage/groups/sol/roster/list";
  await expect(reads.read(path, session)).rejects.toThrow("sin acceso");
  expect(await reads.read(path, session)).toBe("respuesta");
});

it("solo anticipa pestañas del grupo actual y descarta lecturas al entrar a herramientas", () => {
  const reads = createTabReads();
  reads.navigate("sol", "pagos", "/admin/groups/luna?tab=reportes", session);
  reads.navigate("sol", "reportes", "/admin/groups/sol?tab=reportes", session);
  expect(api).not.toHaveBeenCalled();
  reads.navigate("sol", "pagos", "/admin/groups/sol?tab=reportes", session);
  expect(api).toHaveBeenCalledWith(reports, session, undefined, undefined, expect.any(Object));
  reads.navigate("sol", "reportes", "/admin/groups/sol?tab=pagos&view=tools", session);
  expect(reads.take(reports, session)).toBeUndefined();
  expect(api).toHaveBeenCalledTimes(1);
});

it.each(["reports/summary", "portfolio/list", "portfolio/requests"])("reutiliza %s al volver y revalida al actualizar explícitamente", async suffix => {
  const reads = createTabReads();
  const path = "manage/groups/sol/" + suffix;
  const old = { total: 15 };
  vi.mocked(api).mockImplementation(async (_path, _session, _body, _method, check) => {
    if (check) check.tag = "v1";
    return old;
  });
  await reads.read(path, session);
  reads.prepare(suffix === "reports/summary" ? "reportes" : "prestamos", "sol", session);
  await reads.read(path, session);
  const calls = () => vi.mocked(api).mock.calls.filter(([route]) => route === path);
  expect(calls()).toHaveLength(1);
  await reads.read(path, session);
  expect(calls()).toHaveLength(2);
  expect(calls()[1][4]?.previous).toEqual({ tag: "v1", data: old });
  invalidateRecentReads();
  await reads.read(path, session);
  expect(calls()[2][4]?.previous).toBeUndefined();
  await reads.read(path, { ...session, sessionId: "other" });
  expect(calls()[3][4]?.previous).toBeUndefined();
  reads.clear();
  await reads.read(path, session);
  expect(calls()[4][4]?.previous).toBeUndefined();
});

it("adelanta las lecturas de la pestaña elegida sin repetirlas ni mezclar áreas", async () => {
  const admin = { ...session, role: "admin" as const };
  const reads = createTabReads();
  reads.navigate(undefined, undefined, "/admin", admin);
  expect(api).toHaveBeenCalledTimes(2);
  expect(await reads.take("manage/directory/accounts", admin)).toBe("respuesta");
  expect(reads.take("manage/directory/accounts", admin)).toBeUndefined();
  reads.navigate(undefined, undefined, "/admin/personal", admin, "business");
  expect(reads.take("manage/directory/requests", admin)).toBeUndefined();
  expect(reads.take("manage/personal", admin)).toBeUndefined();
  expect(await reads.take("manage/business", admin)).toBe("respuesta");
  reads.navigate(undefined, undefined, "/admin/subscriptions", admin);
  invalidateRecentReads();
  expect(reads.take("manage/services", admin)).toBeUndefined();
});

it("no adelanta consultas del administrador desde la sesión de un socio ni sin conexión", () => {
  const reads = createTabReads();
  reads.navigate(undefined, undefined, "/admin", { ...session, role: "user" });
  reads.navigate(undefined, undefined, "/admin", { ...session, role: "admin", offline: true });
  expect(api).not.toHaveBeenCalled();
});

it("usa la primera pestaña configurada e ignora identificadores obsoletos", () => {
  expect(adminLanding({ admin: ["retired", "personal", "groups"] })).toBe("/admin/personal");
  expect(adminLanding({ admin: ["services", "personal"] })).toBe("/admin/subscriptions");
  expect(adminLanding({ admin: ["groups"] })).toBe("/admin/groups");
});

it("al entrar adelanta la primera pestaña y al volver en un segundo no repite lecturas", async () => {
  const admin = { ...session, role: "admin" as const };
  const reads = createTabReads();
  const go = (from: string | undefined, tab: string) =>
    reads.navigate(from ? "sol" : undefined, from, "/admin/groups/sol?tab=" + tab, admin);
  const portfolio = () => Promise.all(["list", "requests"].map(suffix =>
    reads.read("manage/groups/sol/portfolio/" + suffix, admin)));
  vi.useFakeTimers();
  try {
    go(undefined, "prestamos");
    expect(api).toHaveBeenCalledTimes(2);
    await portfolio();
    go("prestamos", "reportes");
    await reads.read(reports, admin);
    vi.advanceTimersByTime(1000);
    go("reportes", "prestamos");
    await portfolio();
    expect(api).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(9000);
    go("prestamos", "reportes");
    expect(api).toHaveBeenCalledTimes(4);
  } finally { vi.useRealTimers(); }
});

it("comparte la consulta todavía en vuelo y descarta la respuesta anterior a un pago", async () => {
  const reads = createTabReads();
  let resolve!: (data: number) => void;
  vi.mocked(api).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const first = reads.read(reports, session);
  reads.prepare("config", "sol", session);
  reads.prepare("reportes", "sol", session);
  expect(reads.read(reports, session)).toBe(first);
  expect(vi.mocked(api).mock.calls.filter(([p]) => p === reports)).toHaveLength(1);
  invalidateRecentReads();
  resolve(1);
  await expect(first).rejects.toThrow("vigente");
  expect(reads.peek(reports, session)).toBeUndefined();
  expect(await reads.read(reports, session)).toBe("respuesta");
});

it("prepara solo resúmenes habilitados y cancela las precargas al salir", async () => {
  vi.useFakeTimers();
  try {
    const reads = createTabReads();
    reads.warm("sol", session, true, "pagos")?.();
    reads.warm("sol", session, false, "overview");
    expect(api).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(vi.mocked(api).mock.calls.map(([path]) => path)).toEqual([
      reports, "manage/groups/sol/settings/summary",
    ]);
    expect(loadWithCopy).toHaveBeenCalledTimes(1);
    expect(reads.peek(reports, session)).toBe("respuesta");
    reads.prepare("reportes", "sol", session);
    await reads.read(reports, session);
    expect(api).toHaveBeenCalledTimes(2);
    reads.prepare("overview", "luna", session);
    expect(reads.peek(reports, session)).toBeUndefined();
  } finally { vi.useRealTimers(); }
});

it("conserva Personal al visitar Servicios, pero nunca tras un cambio o en otra sesión", async () => {
  const reads = createTabReads();
  const admin = { ...session, role: "admin" as const };
  const open = async (path: string, key: string) => {
    reads.navigate(undefined, undefined, "/admin/" + path, admin);
    await reads.take("manage/" + key, admin);
  };
  await open("personal", "personal");
  await open("subscriptions", "services");
  await open("personal", "personal");
  expect(api).toHaveBeenCalledTimes(2);
  expect(reads.peek("manage/personal", { ...admin, sessionId: "two" })).toBeUndefined();
  invalidateRecentReads();
  await open("personal", "personal");
  expect(api).toHaveBeenCalledTimes(3);
  reads.clear();
  expect(reads.peek("manage/personal", admin)).toBeUndefined();
});

it("reutiliza Capital y el mes del titular solo en la sesión y el grupo correctos", async () => {
  const reads = createTabReads();
  const admin = { ...session, role: "admin" as const };
  const capital = "manage/groups/sol/capital/summary";
  const personal = "manage/personal/uno?month=2026-12";
  for (const path of [capital, personal]) {
    await reads.query(path, admin, true);
    await reads.query(path, admin, true);
  }
  expect(api).toHaveBeenCalledTimes(2);
  expect(reads.peek(personal.replace("uno", "dos"), admin)).toBeUndefined();
  expect(reads.peek(personal.replace("12", "11"), admin)).toBeUndefined();
  expect(reads.peek(personal, session)).toBeUndefined();
  await reads.query(capital, admin, false);
  expect(api).toHaveBeenCalledTimes(3);
  invalidateRecentReads();
  expect(reads.peek(personal, admin)).toBeUndefined();
  expect(reads.peek(capital, admin)).toBeUndefined();
});

it("conserva el reporte al precargar sin cruzar escrituras ni grupos", async () => {
  const reads = createTabReads();
  await reads.query(reports, session);
  const refresh = reads.query(reports, session);
  expect(reads.preview(reports, session)).toBe("respuesta");
  expect(reads.peek(reports, session)).toBeUndefined();
  invalidateRecentReads();
  expect(reads.preview(reports, session)).toBeUndefined();
  await expect(refresh).rejects.toThrow("vigente");
  await reads.query(reports, session);
  reads.prepare("overview", "otro", session);
  expect(reads.preview(reports, session)).toBeUndefined();
});

it("prepara solo listas completas de la visita vigente sin consumir la lectura de navegación", async () => {
  const reads = createTabReads();
  const list = "manage/groups/sol/portfolio/list";
  await reads.query(list, session);
  expect(reads.ready("prestamos", "sol", session)).toBe(false);
  await reads.query("manage/groups/sol/portfolio/requests", session);
  expect(reads.ready("prestamos", "sol", session)).toBe(true);
  expect(reads.ready("prestamos", "sol", { ...session, sessionId: "otro" })).toBe(false);
  reads.prepare("reportes", "sol", session);
  await Promise.resolve();
  expect(await reads.take(reports, session)).toBe("respuesta");
  expect(reads.ready("reportes", "sol", session)).toBe(true);
  expect(reads.ready("reportes", "luna", session)).toBe(false);
  expect(api).toHaveBeenCalledTimes(3);
  invalidateRecentReads();
  expect(reads.ready("reportes", "sol", session)).toBe(false);
  expect(reads.ready("prestamos", "sol", session)).toBe(false);
});

it("no prepara Caja desde el disco, sin conexión ni fuera del grupo", async () => {
  const reads = createTabReads();
  await reads.query(reports, session);
  vi.mocked(peekCopy).mockReturnValue({ savedAt: 1, data: "disco" });
  expect(reads.ready("pagos", "sol", session)).toBe(false);
  vi.mocked(recentCopy).mockReturnValue({ savedAt: Date.now(), data: "actual" });
  expect(reads.ready("pagos", "sol", session)).toBe(true);
  expect(reads.ready("pagos", "luna", session)).toBe(false);
  expect(reads.ready("pagos", "sol", { ...session, offline: true })).toBe(false);
  expect(loadWithCopy).not.toHaveBeenCalled();
});

it("avisa al finalizar la lectura lenta de toda la cartera sin repetir peticiones", async () => {
  vi.useFakeTimers();
  try {
    const reads = createTabReads();
    const notify = vi.fn();
    const cancel = reads.onWarm(notify);
    let finish!: (data: string) => void;
    vi.mocked(api).mockResolvedValueOnce("lista").mockImplementationOnce(
      () => new Promise<string>(resolve => { finish = resolve; }),
    );
    reads.warm("sol", session, true, "pagos");
    await vi.advanceTimersByTimeAsync(900);
    expect(reads.ready("prestamos", "sol", session)).toBe(false);
    expect(notify).not.toHaveBeenCalled();
    finish("solicitudes");
    await vi.advanceTimersByTimeAsync(1);
    expect(notify).toHaveBeenCalledWith("prestamos", "sol", session);
    expect(reads.ready("prestamos", "sol", session)).toBe(true);
    expect(vi.mocked(api).mock.calls.map(([path]) => path)).toEqual([
      "manage/groups/sol/portfolio/list", "manage/groups/sol/portfolio/requests",
      reports, "manage/groups/sol/settings/summary", "manage/groups/sol/roster/list",
    ]);
    cancel();
    notify.mockClear();
    reads.warm("sol", session, true, "pagos");
    await vi.advanceTimersByTimeAsync(300);
    expect(notify).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it.each([401, 403, 429, 503])("solo continúa hacia Reportes si falla un servicio aislado (%i)", async status => {
  vi.useFakeTimers();
  try {
    const reads = createTabReads();
    vi.mocked(api).mockRejectedValueOnce({ status });
    reads.warm("sol", session, true, "pagos");
    await vi.advanceTimersByTimeAsync(300);
    expect(reads.ready("reportes", "sol", session)).toBe(status === 503);
    expect(reads.ready("prestamos", "sol", session)).toBe(false);
  } finally { vi.useRealTimers(); }
});

it.each(["grupo", "saldo", "salida"])("descarta la precarga tardía al cambiar %s", async change => {
  vi.useFakeTimers();
  try {
    const reads = createTabReads();
    const notify = vi.fn();
    reads.onWarm(notify);
    let finish!: (data: string) => void;
    vi.mocked(api).mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }));
    const stop = reads.warm("sol", session, true, "pagos");
    await vi.advanceTimersByTimeAsync(300);
    if (change === "grupo") reads.prepare("reportes", "luna", session);
    if (change === "saldo") invalidateRecentReads();
    if (change === "salida") stop?.();
    finish("tarde");
    await vi.advanceTimersByTimeAsync(100);
    expect(notify).not.toHaveBeenCalled();
    expect(api).toHaveBeenCalledTimes(change === "grupo" ? 2 : 1);
  } finally { vi.useRealTimers(); }
});
