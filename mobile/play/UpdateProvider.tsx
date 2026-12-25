import { useUpdatePaused } from "../src/updateAccess";
import React, { useEffect, useState } from "react";
import { AppState, Linking, Modal, Pressable, Text, ToastAndroid, View } from "react-native";
import { requireNativeModule } from "expo-modules-core";
import * as Application from "expo-application";
import config from "../app.json";

// La versión de Play delega la instalación y las actualizaciones a la tienda.
const listing = "https://play.google.com/store/apps/details?id=" + config.expo.android.package;
const updates = {
  version: Application.nativeApplicationVersion || config.expo.version,
  async check() {
    try {
      await Linking.openURL(listing);
    } catch {
      ToastAndroid.show("Abre Google Play y busca SOMA para comprobar las actualizaciones.", ToastAndroid.LONG);
    }
  },
};

export const useUpdates = () => updates;

export function UpdateProvider({ children }: { children: React.ReactNode }) {
  const paused = useUpdatePaused();
  const [state, setState] = useState<"checking" | "current" | "required" | "error">("checking");
  const [attempt, increment] = React.useReducer(n => n + 1, 0);
  const retry = React.useCallback(() => { setState("checking"); increment(); }, []);
  useEffect(() => {
    if (paused) return;
    let live = true;
    const timer = setTimeout(() => { live = false; setState("error"); }, 12000);
    async function verify() {
      try {
        const required = await requireNativeModule<{ required(): Promise<boolean> }>("PlayVersion").required();
        if (live) setState(required ? "required" : "current");
      } catch {
        if (live) setState("error");
      } finally { clearTimeout(timer); }
    }
    void verify();
    const subscription = AppState.addEventListener("change", status => {
      if (status === "active") retry();
    });
    return () => { live = false; clearTimeout(timer); subscription.remove(); };
  }, [attempt, retry, paused]);
  const checking = state === "checking";
  return <>{children}
    <Modal visible={!paused && state !== "current"} onRequestClose={() => {}}>
      <View style={{ flex: 1, justifyContent: "center", padding: 30, backgroundColor: "#103e34", gap: 20 }}>
        <Text style={{ color: "#ffc452", fontWeight: "800", letterSpacing: 3 }}>SOMA</Text>
        <Text style={{ color: "white", fontSize: 26, fontWeight: "700" }}>
          {checking ? "Comprobando versión…" : state === "required" ? "Actualiza SOMA para continuar" : "No pudimos verificar tu versión"}
        </Text>
        {!checking && <>
          <Text style={{ color: "white", fontSize: 16 }}>{state === "required"
            ? "Instala la última versión en Google Play y vuelve a abrir SOMA."
            : "Revisa tu conexión y comprueba que usas la cuenta de Google Play con la que instalaste SOMA."}</Text>
          <Pressable accessibilityRole="button" onPress={updates.check} style={{ backgroundColor: "#ffc452", padding: 16, borderRadius: 16 }}>
            <Text style={{ textAlign: "center", fontWeight: "700" }}>Abrir Google Play</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => retry()} style={{ padding: 14 }}>
            <Text style={{ textAlign: "center", color: "white" }}>Reintentar</Text>
          </Pressable>
        </>}
      </View>
    </Modal>
  </>;
}
