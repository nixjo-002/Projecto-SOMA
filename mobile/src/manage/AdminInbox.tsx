import { prepareNotices } from "../member/noticePermission";
import {
  history,
  eventLabels,
  securityKey,
  type DeviceEvent,
  type HistoryLine,
} from "../member/noticeHistory";
import { QuietHours, isQuiet } from "../member/NoticeSettings";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, Switch, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Notifications from "expo-notifications";
import { api, type Session } from "../api";
import { brand, control } from "../brand";
import Tap from "../components/Tap";
import { Sheet, GhostButton, Chips } from "../member/finance/kit";
import { Card, Eyebrow, Row, s } from "../member/ui";
import { readText, writeText } from "../offline/files";
import { additions, labels, preview, noticeKey, unread, type Notice, type Topic } from "./inbox";

const icons = {
  cash: "wallet-outline",
  loans: "cash-outline",
  services: "briefcase-outline",
  receipts: "receipt-outline",
} as const;
const pref = "admin-alerts";
const read = "admin-seen";
const channel = "admin-review";
const android = Platform.OS === "android";
function list(value: string | null): string[] {
  try {
    const rows: unknown = JSON.parse(value ?? "[]");
    return Array.isArray(rows) ? rows.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function AdminInbox({ session, visit }: { session: Session; visit: (n: Notice) => void }) {
  const user = session.user.id;
  const [rows, set] = useState<Notice[]>([]);
  const [seen, mark] = useState<string[]>([]);
  const [topics, choose] = useState<string[]>([]);
  const [open, show] = useState(false);
  const [panel, pick] = useState("pending");
  const [devices, links] = useState<DeviceEvent[]>([]);
  const [log, save] = useState<HistoryLine[]>([]);
  const [settings, configure] = useState(false);
  const [ready, start] = useState(false);
  const [error, fail] = useState(false);
  const [busy, wait] = useState(false);
  const [issue, warn] = useState("");
  const last = useRef<Notice[] | null>(null);
  const enabled = useRef<string[]>([]);
  const loading = useRef(false);
  const live = useRef(false);
  const load = useCallback(async () => {
    if (session.offline) {
      fail(true);
      start(true);
      return;
    }
    if (loading.current || AppState.currentState !== "active") return;
    loading.current = true;
    try {
      const result = await api<Notice[]>("manage/inbox", session);
      if (!live.current) return;
      const fresh = last.current ? additions(last.current, result) : [];
      last.current = result;
      const raw = await readText(session.user.id, "admin-notice-log");
      if (!live.current) return;
      let previous: HistoryLine[] = [];
      try {
        const parsed: unknown = JSON.parse(raw ?? "[]");
        if (Array.isArray(parsed)) previous = parsed;
      } catch {
        previous = [];
      }
      const current = history(
        previous,
        result.map((n) => ({
          key: noticeKey(n),
          at: Date.parse(n.latest),
          title: labels[n.topic],
          source: n.name ?? "SOMA",
        })),
      );
      save(current.filter((line) => !result.some((n) => noticeKey(n) === line.key)));
      if (current[0]?.key !== previous[0]?.key)
        void writeText(session.user.id, "admin-notice-log", JSON.stringify(current)).catch(() =>
          warn("No se pudo guardar el historial."),
        );
      set(result);
      fail(false);
      if (
        android &&
        AppState.currentState === "active" &&
        !isQuiet(session.user.id) &&
        fresh.some((n) => enabled.current.includes(n.topic))
      ) {
        void Notifications.scheduleNotificationAsync({
          identifier: "admin-inbox",
          content: { title: "Administración", body: [...new Set(fresh.filter(n => enabled.current.includes(n.topic)).map(n => labels[n.topic]))].join(" · "), data: { adminInbox: true } },
          trigger: { channelId: channel },
        }).catch(() => warn("Revisa los permisos de avisos en Android."));
      }
    } catch {
      if (live.current) fail(true);
    } finally {
      loading.current = false;
      if (live.current) start(true);
    }
  }, [session]);
  useEffect(() => {
    live.current = true;
    void prepareNotices(true).catch(() => {});
    void Promise.all([readText(user, read), readText(user, pref)]).then(([done, alerts]) => {
      if (!live.current) return;
      mark(list(done));
      enabled.current = alerts === null ? Object.keys(labels) : list(alerts);
      choose(enabled.current);
      void load();
    });
    let timer: ReturnType<typeof setInterval> | undefined;
    function schedule() {
      clearInterval(timer);
      if (AppState.currentState === "active") timer = setInterval(() => void load(), 60000);
    }
    schedule();
    const app = AppState.addEventListener("change", () => {
      schedule();
      void load();
    });
    function tapped(response: Notifications.NotificationResponse | null) {
      if (response?.notification.request.content.data?.adminInbox !== true) return;
      Notifications.clearLastNotificationResponse();
      configure(false);
      pick("pending");
      show(true);
      void load();
    }
    const listener = android ? Notifications.addNotificationResponseReceivedListener(tapped) : null;
    if (android) tapped(Notifications.getLastNotificationResponse());
    return () => {
      live.current = false;
      clearInterval(timer);
      app.remove();
      listener?.remove();
    };
  }, [user, load]);
  useEffect(() => {
    if (session.offline) return;
    let active = true;
    void api<DeviceEvent[]>("notifications/security", session)
      .then((result) => {
        if (active) links(result);
      })
      .catch(() => {
        if (active && open) warn("No se pudo actualizar Seguridad.");
      });
    return () => {
      active = false;
    };
  }, [open, session]);
  const securityCount = devices.filter((d) => !seen.includes(securityKey(d))).length;
  const fresh = unread(rows, seen);
  const total = fresh.length + securityCount;
  function remember(items: Notice[]) {
    const keys = Array.from(new Set([...items.map(noticeKey), ...seen])).slice(0, 300);
    mark(keys);
    void writeText(user, read, JSON.stringify(keys)).catch(() => warn("No se guardó la lectura."));
  }
  async function toggle(topic: Topic, on: boolean) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      if (on) {
        await Notifications.setNotificationChannelAsync(channel, {
          name: "Administración",
          importance: Notifications.AndroidImportance.DEFAULT,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        });
        if (!(await Notifications.requestPermissionsAsync()).granted) {
          warn("Permite las notificaciones de SOMA en Android.");
          return;
        }
      }
      const next = on ? [...topics, topic] : topics.filter((x) => x !== topic);
      await writeText(user, pref, JSON.stringify(next));
      enabled.current = next;
      choose(next);
    } catch {
      warn("No se pudo guardar la preferencia.");
    } finally {
      wait(false);
    }
  }
  function section(title: string, items: Notice[]) {
    if (!items.length) return null;
    return (
      <>
        <Eyebrow>{title}</Eyebrow>
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {items.map((n, i) => {
            const isNew = fresh.includes(n);
            return (
              <Tap
                key={noticeKey(n)}
                accessibilityRole="button"
                onPress={() => {
                  remember([n]);
                  show(false);
                  visit(n);
                }}
                style={[st.line, i > 0 && st.border]}
              >
                <View style={[st.icon, n.topic === "cash" && { backgroundColor: "#E5F3EB" }]}>
                  <Ionicons name={icons[n.topic]} size={21} color={brand.forest} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[s.label, !isNew && { fontWeight: "500" }]}>{labels[n.topic]}</Text>
                  <Text style={s.small}>
                    {n.name ?? (n.topic === "services" ? "Altas y renovaciones" : "Últimos 100 recibidos")}
                  </Text>
                  <Text style={s.small}>{preview(n)}</Text>
                </View>
                {isNew && <View style={st.dot} />}
                <Text style={s.label}>{n.total}</Text>
                <Ionicons name="chevron-forward" color={brand.muted} size={16} />
              </Tap>
            );
          })}
        </Card>
      </>
    );
  }
  return (
    <>
      <Tap
        style={st.bell}
        accessibilityLabel={`Avisos de administración, ${total} sin leer`}
        accessibilityRole="button"
        onPress={() => {
          configure(false);
          pick("pending");
          show(true);
          void load();
        }}
      >
        <Ionicons name="notifications-outline" size={23} color={brand.surface} />
        {!!total && (
          <View style={st.badge}>
            <Text style={st.number}>{total > 99 ? "99+" : total}</Text>
          </View>
        )}
      </Tap>
      <Sheet
        visible={open}
        title={settings ? "Avisos del teléfono" : "Avisos"}
        pageKey={settings ? "settings" : panel}
        onClose={() => show(false)}
        onBack={settings ? () => configure(false) : undefined}
      >
        {!settings && (
          <Chips
            selected={panel}
            items={[
              { key: "pending", label: "Actividad" },
              { key: "history", label: "Historial" },
              { key: "security", label: securityCount ? "Seguridad · " + securityCount : "Seguridad" },
            ]}
            onPick={(key) => {
              pick(key);
              if (key === "security") {
                const next = Array.from(new Set([...devices.map(securityKey), ...seen])).slice(0, 300);
                mark(next);
                void writeText(user, read, JSON.stringify(next)).catch(() =>
                  warn("No se guardó la lectura."),
                );
              }
            }}
          />
        )}
        {!settings && panel === "security" ? (
          <>
            {!devices.length && <Text style={s.small}>Sin vinculaciones recientes.</Text>}
            {devices.map((d) => (
              <Card key={securityKey(d)}>
                <Text style={s.label}>{eventLabels[d.kind]}</Text>
                <Text style={s.small}>
                  {d.device ?? "Dispositivo"} · {new Date(d.at).toLocaleString("es-EC")}
                </Text>
              </Card>
            ))}
          </>
        ) : !settings && panel === "history" ? (
          <>
            {!log.length && <Text style={s.small}>Sin avisos anteriores.</Text>}
            {log.map((item) => (
              <View key={item.key} style={st.line}>
                <Ionicons name="time-outline" color={brand.muted} size={20} />
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{item.title}</Text>
                  <Text style={s.small}>
                    {item.source} · {new Date(item.at).toLocaleString("es-EC")}
                  </Text>
                </View>
              </View>
            ))}
          </>
        ) : settings ? (
          <>
            <QuietHours user={user} />
            <Card>
              {(Object.keys(labels) as Topic[]).map((t) => (
                <Row key={t}>
                  <Text style={[s.label, { flex: 1 }]}>{labels[t]}</Text>
                  <Switch
                    accessibilityLabel={labels[t]}
                    disabled={busy}
                    value={topics.includes(t)}
                    trackColor={{ true: brand.forest }}
                    onValueChange={(v) => void toggle(t, v)}
                  />
                </Row>
              ))}
            </Card>
            <Text style={s.small}>
              SOMA revisa las novedades cada minuto con la app abierta y al volver. Los avisos ocultan nombres
              e importes.
            </Text>
          </>
        ) : (
          <>
            {error && <GhostButton label="No se pudo actualizar · Reintentar" onPress={() => void load()} />}
            {!ready && <Text style={s.small}>Consultando avisos…</Text>}
            {ready && !rows.length && !error && (
              <Card>
                <Row>
                  <Ionicons name="checkmark-circle" color={brand.forest} size={25} />
                  <Text style={s.label}>Todo al día</Text>
                </Row>
              </Card>
            )}
            {section(
              "Por revisar",
              rows.filter((n) => n.topic !== "cash"),
            )}
            {section(
              "Últimas 24 horas",
              rows.filter((n) => n.topic === "cash"),
            )}
            {!!fresh.length && <GhostButton label="Marcar todo como leído" onPress={() => remember(rows)} />}
            {android && <GhostButton label="Avisos del teléfono" onPress={() => configure(true)} />}
          </>
        )}
        {!!issue && <Text style={s.fine}>{issue}</Text>}
      </Sheet>
    </>
  );
}
const st = StyleSheet.create({
  bell: { width: control.target, height: control.target, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    right: 1,
    top: 2,
    paddingHorizontal: 4,
    minWidth: 18,
    borderRadius: 10,
    backgroundColor: brand.goldSoft,
    alignItems: "center",
  },
  number: { color: brand.forest, fontSize: 12, fontWeight: "800", lineHeight: 18 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: brand.forest },
  line: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 15 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#DDE5DE" },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: brand.goldWash,
    alignItems: "center",
    justifyContent: "center",
  },
});
