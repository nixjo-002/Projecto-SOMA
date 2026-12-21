import { PermissionsAndroid, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { readText, writeText } from "../offline/files";
import { reminderTimes } from "./activity";
import type { PanelGroup } from "./panelGroups";

const native = requireOptionalNativeModule<{
  enabled(): Promise<boolean>;
  replace(user: string, dates: string[]): Promise<void>;
}>("SomaReminders");
export const canSchedule = Platform.OS === "android" && !!native;
const pref = "due-reminders";
export async function hasReminders(user: string) {
  return !!native && (await readText(user, pref)) === "on" && (await native.enabled());
}
export async function replaceReminders(user: string, groups: PanelGroup[]) {
  if (!native || !(await hasReminders(user))) return;
  await native.replace(user, reminderTimes(groups, Date.now()));
}
export async function toggleReminders(user: string, groups: PanelGroup[], on: boolean) {
  if (!native) return false;
  if (on) {
    if (Platform.OS === "android" && Platform.Version >= 33 && !(await native.enabled())) {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) return false;
    }
    if (!(await native.enabled())) return false;
  }
  await native.replace(user, on ? reminderTimes(groups, Date.now()) : []);
  await writeText(user, pref, on ? "on" : null);
  return true;
}

export async function cancelReminders(user: string) {
  await native?.replace(user, []);
}
