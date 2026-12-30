import * as Background from "expo-background-task";
import * as Tasks from "expo-task-manager";
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { api } from "../api";
import { readSession } from "../session";
import { readPreference, writeText } from "../offline/files";
import type { Workshop } from "../business/model";
import { todayEcuador } from "./finance/input";
import type { MyFinance } from "./finance/types";
import { personalRequest } from "./personalRequest";
import { enabled, read, remote, syncCourtesies, syncLocalNotices, syncModule } from "./localNotices";
import { businessAlerts, financeAlerts } from "./moduleAlerts";
import type { PanelGroup } from "./panelGroups";
import { availableModules, type ServiceCatalog } from "./serviceNavigation";

const task = "soma-background-notices";
export const optedIn = (user: string) => readPreference(user, task) !== "off";

export async function restoreBackground(user: string) {
  if (
    Platform.OS === "android" &&
    optedIn(user) &&
    (await Notifications.getPermissionsAsync()).granted &&
    !(await Tasks.isTaskRegisteredAsync(task)) &&
    optedIn(user)
  )
    await Background.registerTaskAsync(task, { minimumInterval: 30 });
}

export async function configureBackground(user: string, on: boolean) {
  if (on) {
    if ((await Background.getStatusAsync()) !== Background.BackgroundTaskStatus.Available)
      throw new Error("Android ha restringido las tareas de fondo.");
    if (!(await Notifications.requestPermissionsAsync()).granted)
      throw new Error("Permite las notificaciones de SOMA en Android.");
    if (!(await Tasks.isTaskRegisteredAsync(task)))
      await Background.registerTaskAsync(task, { minimumInterval: 30 });
  } else if (await Tasks.isTaskRegisteredAsync(task)) {
    await Background.unregisterTaskAsync(task);
  }
  await writeText(user, task, on ? "on" : "off");
}

export async function checkNotices() {
  if (AppState.currentState === "active") return;
  const session = await readSession();
  if (!session || session.role !== "user" || session.offline) return;
  const user = session.user.id;
  if (!optedIn(user) || !(await Notifications.getPermissionsAsync()).granted) return;
  async function current() {
    const latest = await readSession();
    return (
      latest?.user.id === user &&
      latest.sessionId === session!.sessionId &&
      optedIn(user) &&
      AppState.currentState !== "active"
    );
  }
  const prefs = await read(user);
  const jobs: Promise<void>[] = [];
  if (!remote && (prefs.payments || prefs.loans)) {
    jobs.push(
      api<PanelGroup[]>("member/panel", session).then(async (groups) => {
        if (await current()) await syncLocalNotices(session, groups);
      }),
    );
  }
  const finance = readPreference(user, "notice-finance") === "on" && enabled(user, "personal").length > 0;
  const shopId = readPreference(user, "notice-shop");
  const business = !!shopId && enabled(user, "shop-" + shopId).length > 0;
  const courtesy =
    readPreference(user, "check-courtesy") === "on" &&
    readPreference(user, "subscription-reminders") !== "off";
  if (finance || business || courtesy) {
    jobs.push(
      api<ServiceCatalog>("renewals", session).then(async (catalog) => {
        if (!(await current())) return;
        if (courtesy) await syncCourtesies(user, catalog.plans);
        const access = availableModules(catalog, 0, 0, false, false);
        const today = todayEcuador();
        const scope = "shop-" + catalog.shopId;
        const modules: Promise<void>[] = [];
        if (finance && access.finanzas) {
          modules.push(
            api<MyFinance>(personalRequest(today.slice(0, 7)).path, session).then(async (data) => {
              if (await current()) await syncModule(user, "finance", "personal", financeAlerts(data, today));
            }),
          );
        }
        if (business && access.negocio && catalog.shopId === shopId && enabled(user, scope).length) {
          modules.push(
            api<Workshop>("business", session).then(async (data) => {
              if (data.shop?.id === catalog.shopId && (await current()))
                await syncModule(user, "business", scope, businessAlerts(data, data.stock.today ?? today));
            }),
          );
        }
        await finish(modules);
      }),
    );
  }
  await finish(jobs);
}

async function finish(jobs: Promise<void>[]) {
  const results = await Promise.allSettled(jobs);
  if (results.some((r) => r.status === "rejected")) throw new Error("Consulta incompleta");
}

if (Platform.OS === "android") {
  Tasks.defineTask(task, async () => {
    try {
      await checkNotices();
      return Background.BackgroundTaskResult.Success;
    } catch {
      return Background.BackgroundTaskResult.Failed;
    }
  });
}
