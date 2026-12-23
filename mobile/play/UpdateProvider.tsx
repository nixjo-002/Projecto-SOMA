import React from "react";
import { Linking, ToastAndroid } from "react-native";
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
  return <>{children}</>;
}
