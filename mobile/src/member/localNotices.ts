import Constants from "expo-constants";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { Session } from "../api";
import { readPreference, readText, writeText } from "../offline/files";
import { changes, type Settings } from "./noticeModel";
import { silent } from "./noticeHistory";
import type { PanelGroup } from "./panelGroups";
import { alertKeys, newAlerts, type AlertRow } from "./moduleAlerts";

export const remote = Constants.expoConfig?.extra?.groupPush === true;
export const key = "group-notices";
export const history = key + "-seen";
const android = Platform.OS === "android";
export async function read(user: string): Promise<Settings> {
  const raw = await readText(user, key);
  return raw ? JSON.parse(raw) : { payments: true, loans: true };
}

export async function syncLocalNotices(session: Session, groups: PanelGroup[]) {
  if (!android || remote) return;
  const user = session.user.id;
  const settings = await read(user);
  if (!settings.payments && !settings.loans) return;
  const raw = await readText(user, history);
  const { keys, alerts } = changes(groups, settings, raw ? JSON.parse(raw) : null);
  await writeText(user, history, JSON.stringify(keys));
  if (silent(readPreference(user, "quiet-hours"), new Date())) return;
  for (const { category, club } of alerts) {
    await Notifications.scheduleNotificationAsync({
      identifier: "soma-" + category + "-" + club,
      content: {
        title: "SOMA",
        body: "Hay novedades en tu grupo. Toca para revisarlas.",
        data: { category, club, registration: session.sessionId },
      },
      trigger: { channelId: category },
    });
  }
}
export function parse(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) ? value.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function enabled(user: string, scope: string) {
  const saved = readPreference(user, "alerts-" + scope + "-enabled");
  if (saved !== null) return parse(saved);
  return scope === "personal"
    ? ["income", "expense", "loans"]
    : ["web", "deliver", "collect", "bills", "expiry", "low"];
}

export async function syncModule(
  user: string,
  area: "business" | "finance",
  scope: string,
  rows: AlertRow[],
) {
  const key = "alerts-" + scope;
  const last = readPreference(user, key + "-last");
  const current = JSON.stringify(rows.flatMap(alertKeys));
  await writeText(user, key + "-rows", JSON.stringify(rows));
  if (current === last) return;
  const before = [...parse(last), ...parse(readPreference(user, key + "-read"))];
  if (
    android &&
    last &&
    !silent(readPreference(user, "quiet-hours"), new Date()) &&
    newAlerts(rows, before, enabled(user, scope)).length
  ) {
    await Notifications.scheduleNotificationAsync({
      identifier: "soma-" + key,
      content: {
        title: "SOMA",
        body: area === "finance" ? "Hay novedades en Finanzas personales." : "Hay novedades en Mi negocio.",
        data: { moduleAlert: area, scope, account: user },
      },
      trigger: { channelId: area },
    });
  }
  await writeText(user, key + "-last", current);
}
