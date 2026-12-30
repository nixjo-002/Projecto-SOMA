import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, Switch, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Notifications from "expo-notifications";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { readText, writeText } from "../offline/files";
import { Card, Row, s } from "./ui";
import { Sheet, GhostButton } from "./finance/kit";
import { alertKeys, newAlerts, type AlertRow } from "./moduleAlerts";

const icons: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  web: "storefront-outline",
  deliver: "time-outline",
  collect: "cash-outline",
  bills: "calendar-outline",
  expiry: "hourglass-outline",
  low: "layers-outline",
  income: "arrow-down-circle-outline",
  expense: "arrow-up-circle-outline",
  loans: "people-outline",
};
const android = Platform.OS === "android";
type Props = {
  user: string;
  scope: string;
  module: "business" | "finance";
  rows: AlertRow[];
  synced: boolean;
  visit: (page: string, category: string) => void;
};
function parse(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) ? value.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function ModuleBell({ user, scope, module: area, rows, synced, visit }: Props) {
  const title = area === "business" ? "Mi negocio" : "Finanzas personales";
  const key = "alerts-" + scope;
  const [prefs, set] = useState<{ enabled: string[]; read: string[] }>();
  const [open, show] = useState(false);
  const [settings, configure] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const active = useMemo(() => rows.filter((r) => r.ids.length), [rows]);
  const current = useMemo(() => active.flatMap(alertKeys), [active]);
  const seen = new Set(prefs?.read);
  const fresh = (r: AlertRow) => alertKeys(r).some((id) => !seen.has(id));
  const count = prefs ? active.filter(fresh).length : 0;
  const previous = useRef<string[] | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all(["enabled", "read", "last"].map((name) => readText(user, key + "-" + name))).then(
      ([enabled, read, last]) => {
        if (!live) return;
        previous.current = last === null ? null : parse(last);
        set({ enabled: parse(enabled), read: parse(read) });
      },
    );
    return () => {
      live = false;
    };
  }, [user, key]);
  useFocusEffect(
    useCallback(() => {
      if (!android) return;
      function tap(r: Notifications.NotificationResponse | null) {
        const data = r?.notification.request.content.data;
        if (data?.moduleAlert !== area || data?.scope !== scope || data?.account !== user) return;
        Notifications.clearLastNotificationResponse();
        configure(false);
        show(true);
      }
      const subscription = Notifications.addNotificationResponseReceivedListener(tap);
      tap(Notifications.getLastNotificationResponse());
      return () => subscription.remove();
    }, [area, scope, user]),
  );
  useEffect(() => {
    if (!prefs || !synced || AppState.currentState !== "active") return;
    const before = previous.current;
    if (before && before.length === current.length && current.every((id, i) => id === before[i])) return;
    previous.current = current;
    void writeText(user, key + "-last", JSON.stringify(current)).catch(() =>
      fail("No se pudo guardar el historial."),
    );
    if (!android || !before || !newAlerts(active, before, prefs.enabled).length) return;
    void Notifications.scheduleNotificationAsync({
      identifier: "soma-" + key,
      content: { title: "SOMA", body: "Hay novedades en " + title + ".", data: { moduleAlert: area, scope, account: user } },
      trigger: { channelId: area },
    }).catch(() => fail("Revisa los permisos de Android."));
  }, [active, current, prefs, synced, area, scope, title, key, user]);
  function remember(items: AlertRow[]) {
    if (!prefs) return;
    const read = Array.from(new Set([...items.flatMap(alertKeys), ...prefs.read])).slice(
      0,
      Math.max(500, current.length),
    );
    set({ ...prefs, read });
    void writeText(user, key + "-read", JSON.stringify(read)).catch(() =>
      fail("No se pudo guardar la lectura."),
    );
  }
  async function toggle(topic: string, on: boolean) {
    if (busy || !prefs) return;
    wait(true);
    fail("");
    try {
      if (on) {
        await Notifications.setNotificationChannelAsync(area, {
          name: title,
          importance: Notifications.AndroidImportance.DEFAULT,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        });
        if (!(await Notifications.requestPermissionsAsync()).granted) {
          fail("Permite las notificaciones de SOMA en Android.");
          return;
        }
      }
      const enabled = on ? [...prefs.enabled, topic] : prefs.enabled.filter((id) => id !== topic);
      await writeText(user, key + "-enabled", JSON.stringify(enabled));
      set({ ...prefs, enabled });
    } catch {
      fail("No se pudo guardar la preferencia.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={`Avisos de ${title}, ${count} sin leer`}
        style={st.button}
        onPress={() => {
          configure(false);
          show(true);
        }}
      >
        <Ionicons name="notifications-outline" color="white" size={23} />
        {count > 0 && <Text style={st.badge}>{count}</Text>}
      </Tap>
      <Sheet
        visible={open}
        title={settings ? "Avisos del teléfono" : "Avisos"}
        subtitle={synced ? title : "Última copia · " + title}
        pageKey={String(settings)}
        onClose={() => show(false)}
        onBack={settings ? () => configure(false) : undefined}
      >
        {settings ? (
          <>
            <Card>
              {rows.map((row) => (
                <Row key={row.key}>
                  <Text style={[s.label, { flex: 1 }]}>{row.title}</Text>
                  <Switch
                    accessibilityLabel={row.title}
                    trackColor={{ true: brand.forest }}
                    disabled={busy || !prefs}
                    value={!!prefs?.enabled.includes(row.key)}
                    onValueChange={(value) => void toggle(row.key, value)}
                  />
                </Row>
              ))}
            </Card>
            <Text style={s.small}>
              Recibe un aviso al actualizar este módulo si hay nuevos pendientes. Se ocultan los nombres y los
              importes.
            </Text>
          </>
        ) : (
          <>
            {!active.length ? (
              <Card>
                <Row>
                  <Ionicons name="checkmark-circle" color={brand.forest} size={24} />
                  <Text style={s.label}>{synced ? "Todo al día" : "Sin avisos en esta copia"}</Text>
                </Row>
              </Card>
            ) : (
              <Card style={{ gap: 0, paddingVertical: 0 }}>
                {active.map((r, i) => (
                  <Tap
                    key={r.key}
                    accessibilityRole="button"
                    onPress={() => {
                      remember([r]);
                      show(false);
                      visit(r.page, r.key);
                    }}
                    style={[st.line, i > 0 && st.border]}
                  >
                    <View style={st.icon}>
                      <Ionicons name={icons[r.key]} size={21} color={brand.forest} />
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={s.label}>{r.title}</Text>
                      <Text style={s.small}>{r.detail}</Text>
                    </View>
                    {fresh(r) && <View style={st.dot} />}
                    <Text style={s.label}>{r.ids.length}</Text>
                    <Ionicons name="chevron-forward" color={brand.muted} size={16} />
                  </Tap>
                ))}
              </Card>
            )}
            {!!count && <GhostButton label="Marcar todo como leído" onPress={() => remember(active)} />}
            {android && <GhostButton label="Avisos del teléfono" onPress={() => configure(true)} />}
          </>
        )}
        {!!error && <Text style={s.fine}>{error}</Text>}
      </Sheet>
    </>
  );
}
const st = StyleSheet.create({
  button: { width: 44, height: 46, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    right: 0,
    top: 1,
    backgroundColor: brand.goldSoft,
    color: brand.forest,
    fontSize: 12,
    fontWeight: "800",
    minWidth: 19,
    lineHeight: 19,
    textAlign: "center",
    borderRadius: 10,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 15 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E5F3EB",
  },
  dot: { height: 7, width: 7, borderRadius: 4, backgroundColor: brand.forest },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#DDE5DE" },
});
