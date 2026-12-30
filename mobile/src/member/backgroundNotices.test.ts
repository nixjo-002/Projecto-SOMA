import { beforeEach, expect, it, vi } from "vitest";
import { checkNotices, configureBackground } from "./backgroundNotices";
import { syncModule } from "./localNotices";

const mock = vi.hoisted(() => ({
  files: new Map<string, string>(),
  api: vi.fn(),
  session: vi.fn(),
  notify: vi.fn(),
  register: vi.fn(),
  permissions: vi.fn(),
  app: { currentState: "background" },
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" }, AppState: mock.app }));
vi.mock("expo-constants", () => ({ default: {} }));
vi.mock("expo-background-task", () => ({
  BackgroundTaskStatus: { Available: 2 },
  getStatusAsync: async () => 2,
  registerTaskAsync: mock.register,
}));
vi.mock("expo-task-manager", () => ({ defineTask: vi.fn(), isTaskRegisteredAsync: async () => false }));
vi.mock("expo-notifications", () => ({
  scheduleNotificationAsync: mock.notify,
  getPermissionsAsync: mock.permissions,
  requestPermissionsAsync: mock.permissions,
}));
vi.mock("../api", () => ({ api: mock.api }));
vi.mock("../session", () => ({ readSession: mock.session }));
vi.mock("../offline/files", () => {
  const get = (_: string, key: string) => mock.files.get(key) ?? null;
  return {
    readPreference: get,
    readText: get,
    localFiles: () => [...mock.files.keys()].filter((k) => k.startsWith("alerts-shop-")),
    writeText: (_: string, k: string, v: string) =>
      v === null ? mock.files.delete(k) : mock.files.set(k, v),
  };
});
const session = { user: { id: "a" }, role: "user", sessionId: "s" };
const group = { id: "club", activity: [{ kind: "payment_registered", id: "1" }] };
beforeEach(() => {
  vi.resetAllMocks();
  mock.files.clear();
  mock.app.currentState = "background";
  mock.permissions.mockResolvedValue({ granted: true });
  mock.session.mockResolvedValue(session);
  mock.files.set("group-notices", JSON.stringify({ payments: true, registration: "s" }));
  mock.files.set("group-notices-seen", "[]");
  mock.api.mockResolvedValue([group]);
});
it("no consulta sin consentimiento ni en primer plano", async () => {
  await checkNotices();
  await configureBackground("a", true);
  expect(mock.register).toHaveBeenCalledWith(expect.any(String), { minimumInterval: 30 });
  mock.app.currentState = "active";
  await checkNotices();
  mock.app.currentState = "background";
  mock.permissions.mockResolvedValue({ granted: false });
  await checkNotices();
  expect(mock.api).not.toHaveBeenCalled();
});
it("no activa el trabajo si Android rechaza el permiso", async () => {
  mock.permissions.mockResolvedValue({ granted: false });
  await expect(configureBackground("a", true)).rejects.toThrow();
  expect(mock.register).not.toHaveBeenCalled();
});
it("descarta la respuesta si cambió la sesión durante la consulta", async () => {
  await configureBackground("a", true);
  mock.session.mockResolvedValueOnce(session).mockResolvedValue({ ...session, sessionId: "other" });
  await checkNotices();
  expect(mock.notify).not.toHaveBeenCalled();
  expect(mock.files.get("group-notices-seen")).toBe("[]");
});
it("avisa una sola vez y respeta la desactivación", async () => {
  await configureBackground("a", true);
  await checkNotices();
  await checkNotices();
  expect(mock.notify).toHaveBeenCalledTimes(1);
  await configureBackground("a", false);
  await checkNotices();
  expect(mock.api).toHaveBeenCalledTimes(2);
});
it("no descarga negocios ajenos ni finanzas sin acceso", async () => {
  await configureBackground("a", true);
  mock.files.delete("group-notices");
  mock.files.set("alerts-personal-enabled", '["income"]');
  mock.files.set("alerts-shop-one-enabled", '["web"]');
  mock.api.mockResolvedValue({ access: { personal: false, business: true }, shopId: "two" });
  await checkNotices();
  expect(mock.api.mock.calls.map((c) => c[0])).toEqual(["renewals"]);
});
it("comparte la referencia entre segundo plano y pantalla sin repetir el historial", async () => {
  mock.files.set("alerts-shop-one-enabled", '["web"]');
  const update = (id: string) =>
    syncModule("a", "business", "shop-one", [
      { key: "web", title: "Pedidos", page: "web", detail: "", ids: [id] },
    ]);
  await update("old");
  expect(mock.notify).not.toHaveBeenCalled();
  await update("new");
  await update("new");
  expect(mock.notify).toHaveBeenCalledTimes(1);
});
