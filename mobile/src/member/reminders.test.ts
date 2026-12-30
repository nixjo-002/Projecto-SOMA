import { beforeEach, expect, it, vi } from "vitest";
import { cancelReminders, hasReminders, replaceServiceAlarms, toggleReminders } from "./reminders";

const { native, prefs, request } = vi.hoisted(() => ({
  native: { enabled: vi.fn(), replace: vi.fn(), replaceServices: vi.fn() },
  prefs: new Map<string, string | null>(),
  request: vi.fn(),
}));

vi.mock("expo-modules-core", () => ({ requireOptionalNativeModule: () => native }));
vi.mock("react-native", () => ({
  Platform: { OS: "android", Version: 33 },
  PermissionsAndroid: { request, PERMISSIONS: { POST_NOTIFICATIONS: "post" }, RESULTS: { GRANTED: "granted" } },
}));
vi.mock("../offline/files", () => ({
  readText: (id: string, key: string) => prefs.get(id + key),
  writeText: (id: string, key: string, value: string | null) => prefs.set(id + key, value),
}));

beforeEach(() => {
  vi.clearAllMocks();
  prefs.clear();
  native.enabled.mockResolvedValue(true);
});

it("activa ambos calendarios por defecto y permite silenciarlos por cuenta", async () => {
  expect(await hasReminders("a")).toBe(true);
  native.replace.mockClear();
  await replaceServiceAlarms("a", []);
  expect(native.replaceServices).toHaveBeenCalledWith("a", []);
  await toggleReminders("a", [], true, []);
  expect(await hasReminders("a", true)).toBe(true);
  expect(await hasReminders("b", true)).toBe(true);
  await toggleReminders("a", [], false, []);
  expect(await hasReminders("a", true)).toBe(false);
  expect(await hasReminders("a")).toBe(true);
  expect(native.replaceServices).toHaveBeenLastCalledWith("a", []);
  expect(native.replace).not.toHaveBeenCalled();
});

it("no programa ni guarda avisos si Android deniega el permiso", async () => {
  native.enabled.mockResolvedValue(false);
  request.mockResolvedValue("denied");
  expect(await toggleReminders("a", [], true, [])).toBe(false);
  expect(prefs.size).toBe(0);
  expect(native.replaceServices).not.toHaveBeenCalled();
});

it("al desvincular cancela los dos calendarios de la cuenta", async () => {
  await cancelReminders("a");
  expect(native.replace).toHaveBeenCalledWith("a", []);
  expect(native.replaceServices).toHaveBeenCalledWith("a", []);
});
