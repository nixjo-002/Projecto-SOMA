import { TabPreferences } from "../components/TabPreferences";
import { UpdateAccess } from "../updateAccess";
import { useEffect } from "react";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { display } from "../brand";
import { SessionProvider } from "../sessionContext";
import { UpdateProvider } from "../components/UpdateProvider";

// Android conserva el isotipo hasta que se monta la primera vista de SOMA.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  // Non-blocking: titles fall back to the system font until it loads.
  useFonts({ [display]: require("../../assets/fonts/BricolageGrotesque-ExtraBold.ttf") });
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <TabPreferences>
          <UpdateAccess>
            <UpdateProvider>
              <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
            </UpdateProvider>
          </UpdateAccess>
        </TabPreferences>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
