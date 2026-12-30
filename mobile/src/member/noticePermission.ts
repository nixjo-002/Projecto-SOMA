import { readPreference, writeText } from "../offline/files";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { topics } from "./noticeModel";

let pending: Promise<boolean> | undefined;

export function prepareNotices(admin = false) {
  if (Platform.OS !== "android") return Promise.resolve(false);
  if (!pending)
    pending = prepare(admin).finally(() => {
      pending = undefined;
    });
  return pending;
}

async function prepare(admin: boolean) {
  const channels = admin
    ? { "admin-review": "Administración" }
    : { ...topics, services: "Servicios", finance: "Finanzas personales", business: "Mi negocio" };
  await Promise.all(
    Object.entries(channels).map(([id, name]) =>
      Notifications.setNotificationChannelAsync(id, {
        name,
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      }),
    ),
  );
  const permission = await Notifications.getPermissionsAsync();
  if (
    permission.granted ||
    !permission.canAskAgain ||
    Number(Platform.Version) < 33 ||
    readPreference("device", "asked-notifications") === "yes"
  )
    return permission.granted;
  const result = await Notifications.requestPermissionsAsync();
  await writeText("device", "asked-notifications", "yes");
  return result.granted;
}
