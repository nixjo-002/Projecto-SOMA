import { PermissionsAndroid, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { readText, writeText } from "../offline/files";
import { reminderTimes } from "./activity";
import type { PanelGroup } from "./panelGroups";
import type { Renewal } from "./renewals";
import { subscriptionAlarms } from "./subscriptionSchedule";

const native = requireOptionalNativeModule<{
  enabled(): Promise<boolean>;
  replace(user: string, dates: string[]): Promise<void>;
  replaceServices?(user: string, dates: string[]): Promise<void>;
}>("SomaReminders");
export const canSchedule = Platform.OS === "android" && !!native;
export const canScheduleServices = canSchedule && !!native?.replaceServices;
const pref = "due-reminders";
const subscriptions = "subscription-reminders";
export async function hasReminders(user: string, services = false) {
  return (
    !!native && (await readText(user, services ? subscriptions : pref)) === "on" && (await native.enabled())
  );
}
export async function replaceReminders(user: string, groups: PanelGroup[]) {
  if (!native || !(await hasReminders(user))) return;
  await native.replace(user, reminderTimes(groups, Date.now()));
}
export async function replaceServiceAlarms(user: string, plans: Renewal[]) {
  if (!native?.replaceServices || (await readText(user, subscriptions)) !== "on") return;
  await native.replaceServices(user, subscriptionAlarms(plans, Date.now()));
}
export async function toggleReminders(user: string, groups: PanelGroup[], on: boolean, plans?: Renewal[]) {
  if (!native || (plans && !native.replaceServices)) return false;
  if (on) {
    if (Platform.OS === "android" && Platform.Version >= 33 && !(await native.enabled())) {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) return false;
    }
    if (!(await native.enabled())) return false;
  }
  if (plans) await native.replaceServices?.(user, on ? subscriptionAlarms(plans, Date.now()) : []);
  else await native.replace(user, on ? reminderTimes(groups, Date.now()) : []);
  await writeText(user, plans ? subscriptions : pref, on ? "on" : null);
  return true;
}

export async function cancelReminders(user: string) {
  await native?.replace(user, []);
  await native?.replaceServices?.(user, []);
}
