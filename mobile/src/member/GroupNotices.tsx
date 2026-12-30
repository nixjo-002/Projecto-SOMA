import { useEffect, useState } from "react";
import { AppState, Platform, Switch, Text } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { api, type Session } from "../api";
import { readText, writeText } from "../offline/files";
import { brand } from "../brand";
import { Card, Row, s } from "./ui";
import { changes, none, noticeRoute, topics, type Settings, type Topic } from "./noticeModel";
import type { PanelGroup } from "./panelGroups";

const remote = Constants.expoConfig?.extra?.groupPush === true;
const key = "group-notices";
const history = key + "-seen";
const android = Platform.OS === "android";
if (android)
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

async function read(user: string): Promise<Settings> {
  const raw = await readText(user, key);
  return raw ? JSON.parse(raw) : none;
}

async function register(session: Session, settings: Settings, rotated?: string) {
  const { payments, loans } = settings;
  const token =
    payments || loans ? (rotated ?? (await Notifications.getDevicePushTokenAsync()).data) : undefined;
  const result = await api<{ registration: string }>("notifications/device", session, {
    payments,
    loans,
    token,
  });
  await writeText(
    session.user.id,
    key,
    JSON.stringify({ payments, loans, registration: result.registration }),
  );
}

export function GroupNotices({
  session,
  groups,
  offline,
}: {
  session: Session;
  groups: PanelGroup[];
  offline: boolean;
}) {
  const [settings, set] = useState<Settings>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const user = session.user.id;
  useEffect(() => {
    void read(user)
      .then(set)
      .catch(() => fail("No se pudieron leer tus preferencias."));
  }, [user]);
  async function toggle(topic: Topic, on: boolean) {
    if (!settings || busy) return;
    wait(true);
    fail("");
    try {
      const next = { ...settings, [topic]: on };
      if (on) {
        await Notifications.setNotificationChannelAsync(topic, {
          name: topics[topic],
          importance: Notifications.AndroidImportance.DEFAULT,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        });
        if (!(await Notifications.requestPermissionsAsync()).granted) {
          fail("Permite las notificaciones de SOMA en los ajustes de Android.");
          return;
        }
      }
      if (remote) await register(session, next);
      else {
        await writeText(user, history, JSON.stringify(changes(groups, next, null).keys));
        await writeText(user, key, JSON.stringify({ ...next, registration: session.sessionId }));
      }
      set(next);
    } catch {
      fail("No se pudo guardar el cambio. Inténtalo de nuevo.");
    } finally {
      wait(false);
    }
  }
  return (
    <Card>
      {(Object.keys(topics) as Topic[]).map((topic) => (
        <Row key={topic}>
          <Text style={[s.label, { flex: 1 }]}>{topics[topic]}</Text>
          <Switch
            accessibilityLabel={topics[topic]}
            trackColor={{ true: brand.forest }}
            disabled={!settings || busy || offline}
            value={!!settings?.[topic]}
            onValueChange={(value) => void toggle(topic, value)}
          />
        </Row>
      ))}
      <Text style={s.small}>
        {remote
          ? "Recibe avisos en este teléfono sin mostrar nombres ni importes."
          : "Avisos al sincronizar tus grupos al abrir o retomar SOMA."}
      </Text>
      {!!error && <Text style={s.fine}>{error}</Text>}
    </Card>
  );
}

export function useGroupNotices(
  session: Session | null,
  groups: PanelGroup[] | null,
  reload: (manual: boolean) => Promise<void>,
) {
  useEffect(() => {
    if (!android || !session || session.offline) return;
    let away = AppState.currentState === "background";
    const app = AppState.addEventListener("change", (state) => {
      if (state === "background") away = true;
      if (away && state === "active") {
        away = false;
        void reload(true);
      }
    });
    const refresh = async (rotated?: string) => {
      const prefs = await read(session.user.id);
      if (prefs.payments || prefs.loans) await register(session, prefs, rotated);
    };
    const token = remote
      ? Notifications.addPushTokenListener((value) => {
          if (value.type === "android") void refresh(value.data).catch(() => {});
        })
      : null;
    if (remote) void refresh().catch(() => {});
    const incoming = remote ? Notifications.addNotificationReceivedListener(() => void reload(true)) : null;
    return () => {
      app.remove();
      token?.remove();
      incoming?.remove();
    };
  }, [session, reload]);
  useEffect(() => {
    if (!android || !session || session.offline || !groups) return;
    let active = true;
    const user = session.user.id;
    async function open(response: Notifications.NotificationResponse | null) {
      const data = response?.notification.request.content.data;
      if (!data?.registration) return;
      const prefs = await read(user);
      const route = noticeRoute(groups!, prefs, data);
      if (!active || !route) return;
      Notifications.clearLastNotificationResponse();
      router.push(route);
    }
    const taps = Notifications.addNotificationResponseReceivedListener((r) => void open(r).catch(() => {}));
    void open(Notifications.getLastNotificationResponse()).catch(() => {});
    return () => {
      active = false;
      taps.remove();
    };
  }, [session, groups]);
}

export async function syncLocalNotices(session: Session, groups: PanelGroup[]) {
  if (!android || remote) return;
  const user = session.user.id;
  const settings = await read(user);
  if (!settings.payments && !settings.loans) return;
  const raw = await readText(user, history);
  const { keys, alerts } = changes(groups, settings, raw ? JSON.parse(raw) : null);
  await writeText(user, history, JSON.stringify(keys));
  for (const { category, club } of alerts) {
    await Notifications.scheduleNotificationAsync({
      identifier: "soma-" + category + "-" + club,
      content: {
        title: "SOMA",
        body: "Hay novedades en tu grupo. Toca para revisarlas.",
        data: { category, club, registration: settings.registration },
      },
      trigger: { channelId: category },
    });
  }
}
