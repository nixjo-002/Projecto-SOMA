import { beforeEach, describe, expect, it, vi } from "vitest";
import { Linking, ToastAndroid } from "react-native";
import { useUpdates } from "./UpdateProvider";

vi.mock("../src/updateAccess", () => ({ useUpdatePaused: () => false }));
vi.mock("expo-modules-core", () => ({ requireNativeModule: vi.fn() }));
vi.mock("expo-application", () => ({ nativeApplicationVersion: "1.2.3" }));
vi.mock("react-native", () => ({
  Linking: { openURL: vi.fn() },
  ToastAndroid: { show: vi.fn(), LONG: 1 },
}));

describe("Google Play updates", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens only the production store listing on demand", async () => {
    const updates = useUpdates();
    expect(updates.version).toBe("1.2.3");
    expect(Linking.openURL).not.toHaveBeenCalled();
    await updates.check();
    expect(Linking.openURL).toHaveBeenCalledExactlyOnceWith("https://play.google.com/store/apps/details?id=site.bancasoma.app");
  });

  it("explains how to find the app when opening the listing fails", async () => {
    vi.mocked(Linking.openURL).mockRejectedValueOnce(new Error("offline"));
    await useUpdates().check();
    expect(ToastAndroid.show).toHaveBeenCalledWith(expect.stringContaining("Google Play"), ToastAndroid.LONG);
    expect(Linking.openURL).toHaveBeenCalledTimes(1);
  });
});
