import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, Switch, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Notifications from "expo-notifications";
import { api, type Session } from "../api";
import { brand, control } from "../brand";
import Tap from "../components/Tap";
import { Sheet, GhostButton } from "../member/finance/kit";
import { Card, Eyebrow, Row, s } from "../member/ui";
import { readText, writeText } from "../offline/files";
import { additions, labels, noticeKey, unread, type Notice, type Topic } from "./inbox";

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
      set(result);
      fail(false);
      if (
        android &&
        AppState.currentState === "active" &&
        fresh.some((n) => enabled.current.includes(n.topic))
      ) {
        void Notifications.scheduleNotificationAsync({
          identifier: "admin-inbox",
          content: { title: "SOMA", body: "Tienes novedades en Administración.", data: { adminInbox: true } },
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
    void Promise.all([readText(user, read), readText(user, pref)]).then(([done, alerts]) => {
      if (!live.current) return;
      mark(list(done));
      enabled.current = list(alerts);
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
  const fresh = unread(rows, seen);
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
        accessibilityLabel={`Avisos de administración, ${fresh.length} sin leer`}
        accessibilityRole="button"
        onPress={() => {
          configure(false);
          show(true);
          void load();
        }}
      >
        <Ionicons name="notifications-outline" size={23} color={brand.surface} />
        {!!fresh.length && (
          <View style={st.badge}>
            <Text style={st.number}>{fresh.length > 99 ? "99+" : fresh.length}</Text>
          </View>
        )}
      </Tap>
      <Sheet
        visible={open}
        title={settings ? "Avisos del teléfono" : "Avisos"}
        pageKey={String(settings)}
        onClose={() => show(false)}
        onBack={settings ? () => configure(false) : undefined}
      >
        {settings ? (
          <>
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
