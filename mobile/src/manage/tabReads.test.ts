import { beforeEach, expect, it, vi } from "vitest";
import { api, type Session } from "../api";
import { invalidateRecentReads } from "../offline/freshness";
import { loadWithCopy, peekCopy } from "../offline/store";
import { adminLanding, createTabReads } from "./tabReads";

vi.mock("../api", () => ({ api: vi.fn() }));
vi.mock("../offline/store", () => ({ loadWithCopy: vi.fn(), peekCopy: vi.fn() }));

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
  expect(loadWithCopy).toHaveBeenCalledWith(path, session, "cash-sol");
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

it.each(["reports/summary", "portfolio/list", "portfolio/requests"])("revalida %s sin saltar ninguna consulta", async suffix => {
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
