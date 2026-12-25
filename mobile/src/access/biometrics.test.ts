import { authenticateAsync } from "expo-local-authentication";
import { expect, it, vi } from "vitest";
import { confirmBiometric } from "./biometrics";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-local-authentication", () => ({ authenticateAsync: vi.fn() }));

it("solo confirma la identidad si la biometría tuvo éxito", async () => {
  vi.mocked(authenticateAsync).mockResolvedValueOnce({ success: true });
  expect(await confirmBiometric("Entrar")).toBe("ok");
  expect(authenticateAsync).toHaveBeenCalledWith(expect.objectContaining({ disableDeviceFallback: true }));
});

it.each([
  ["user_cancel", "cancel"],
  ["authentication_failed", "failed"],
  ["timeout", "failed"],
  ["lockout", "failed"],
  ["not_enrolled", "unavailable"],
] as const)("distingue el resultado %s", async (error, expected) => {
  vi.mocked(authenticateAsync).mockResolvedValueOnce({ success: false, error });
  expect(await confirmBiometric("Entrar")).toBe(expected);
});
