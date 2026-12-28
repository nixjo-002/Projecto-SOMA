import { feedback, SomaMascot } from "../components/SomaMascot";
import { useRef, useEffect, useMemo, useState } from "react";
import { Linking, StyleSheet, Switch, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { readText, writeText } from "../offline/files";
import { activityFor, activityPath, parseRead, type Activity } from "./activity";
import { canSchedule, hasReminders, toggleReminders } from "./reminders";
import type { PanelGroup } from "./panelGroups";
import { Card, Eyebrow, Row, s } from "./ui";
import { GhostButton, Sheet, Chips } from "./finance/kit";

function ReminderSettings({
  user,
  groups,
  offline,
}: {
  user: string;
  groups: PanelGroup[];
  offline: boolean;
}) {
  const [enabled, set] = useState<boolean>();
  const [busy, wait] = useState(false);
  const [blocked, block] = useState(false);
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    void hasReminders(user)
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [user]);
  async function toggle(on: boolean) {
    if (busy) return;
    wait(true);
    fail(false);
    try {
      const ok = await toggleReminders(user, groups, on);
      block(!ok);
      if (ok) set(on);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <Card>
      <Row>
        <Text style={[s.label, { flex: 1 }]}>Recordatorios del teléfono</Text>
        <Switch
          accessibilityLabel="Recordatorios de vencimientos"
          trackColor={{ true: brand.forest }}
          value={!!enabled}
          disabled={busy || enabled === undefined || (offline && !enabled)}
          onValueChange={toggle}
        />
      </Row>
      <Text style={s.small}>
        Recibe un aviso sin saldos el día anterior o el día del vencimiento. Abre SOMA para actualizar las fechas.
      </Text>
      {offline && <Text style={s.small}>Conéctate para actualizar los vencimientos.</Text>}
      {error && <Text style={s.fine}>No se pudo guardar la preferencia.</Text>}
      {blocked && (
        <GhostButton
          label="Revisar permisos de Android"
          onPress={() => void Linking.openSettings().catch(() => fail(true))}
        />
      )}
    </Card>
  );
}

function Item({ item, unread, onPress }: { item: Activity; unread: boolean; onPress: () => void }) {
  const icon =
    item.target === "prestamo"
      ? "cash-outline"
      : item.target === "grupo"
        ? "people-outline"
        : item.priority
          ? "calendar-outline"
          : "receipt-outline";
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={[unread ? "Sin leer" : "Leído", item.title, item.group.account?.label, item.group.name, item.detail].filter(Boolean).join(
        ", ",
      )}
      onPress={onPress}
      style={styles.item}
    >
      <View
        style={{
          backgroundColor: item.priority ? brand.goldWash : "#E4F1E9",
          width: 42,
          height: 42,
          borderRadius: 21,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {item.target === "grupo" && item.group.card?.closeout
          ? <SomaMascot pose="success" size={40} fallback={<Ionicons name={icon} color={brand.forest} size={22} />} />
          : <Ionicons name={icon} color={brand.forest} size={22} />}
        {unread && <View style={styles.dot} />}
      </View>
      <View style={{ gap: 3, flex: 1 }}>
        <Text style={[s.label, { fontWeight: unread ? "800" : "500" }]}>{item.title}</Text>
        <Text style={s.small}>{item.group.account ? item.group.account.label + " · " : ""}{item.group.name}</Text>
        <Text style={[s.small, item.priority && styles.due]}>{item.detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={brand.muted} />
    </Tap>
  );
}

export function ActivityBell({
  groups,
  user,
  offline = false,
  refresh,
}: {
  groups: PanelGroup[];
  user?: string;
  offline?: boolean;
  refresh?: () => void;
}) {
  const [open, set] = useState(false);
  const [seen, mark] = useState<string[] | null>(user ? null : []);
  const [filter, pick] = useState("all");
  const [limit, show] = useState(12);
  const [error, fail] = useState(false);
  const [example, explain] = useState("");
  const items = useMemo(() => activityFor(groups), [groups]);
  const read = useMemo(() => new Set(seen ?? []), [seen]);
  const unread = items.filter((i) => !read.has(i.key));
  const rows = filter === "new" ? unread : items;
  useEffect(() => {
    if (!user) return;
    let active = true;
    void readText(user, "activity-read").then((raw) => {
      if (active) mark((current) => current ?? parseRead(raw));
    });
    return () => {
      active = false;
    };
  }, [user]);
  function remember(keys: string[]) {
    const next = Array.from(new Set([...keys, ...read])).slice(0, 300);
    mark(next);
    if (user) void writeText(user, "activity-read", JSON.stringify(next)).catch(() => fail(true));
  }
  const visible = useRef(new Set<string>());
  const centers = useRef(new Map<string, number>());
  const range = useRef([0, 0]);
  function viewport(top: number, height: number) {
    range.current = [top, height];
    centers.current.forEach((y, key) => {
      if (y >= top && y < top + height) visible.current.add(key);
    });
  }
  function closeActivity() {
    if (visible.current.size) remember([...visible.current]);
    set(false);
  }
  function visit(item: Activity) {
    if (user && seen && !read.has(item.key) && item.target === "grupo" && item.group.card?.closeout) feedback("close");
    visible.current.add(item.key);
    remember([...visible.current]);
    if (!user) {
      explain(
        "En tu cuenta, este aviso abre " +
          (item.target === "prestamo" ? "Préstamos" : item.target === "grupo" ? "Grupo" : "Pagos") +
          " de " +
          item.group.name +
          ".",
      );
      return;
    }
    set(false);
    router.push(activityPath(item));
  }
  return (
    <>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={`Actividad, ${unread.length} sin leer`}
        onPress={() => {
          visible.current.clear();
          centers.current.clear();
          range.current = [0, 0];
          set(true);
          pick("all");
          show(12);
          explain("");
        }}
        style={{
          backgroundColor: "white",
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="notifications-outline" color={brand.forest} size={25} />
        {seen && unread.length > 0 && (
          <View
            style={{
              position: "absolute",
              right: -2,
              top: -3,
              backgroundColor: brand.forest,
              borderRadius: 12,
              paddingHorizontal: 5,
              minWidth: 21,
              height: 21,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "white", fontSize: 12, fontWeight: "800" }}>
              {unread.length > 99 ? "99+" : unread.length}
            </Text>
          </View>
        )}
      </Tap>
      {open && (
        <Sheet
          visible
          fullHeight
          title="Actividad"
          subtitle={
            !user
              ? "Demostración · Datos ficticios"
              : offline
                ? "Última copia · Sin conexión"
                : "Avisos de tus grupos"
          }
          viewport={viewport}
          onClose={closeActivity}
        >
          <Chips
            selected={filter}
            onPick={(key) => {
              explain("");
              centers.current.clear();
              pick(key);
              show(12);
            }}
            items={[
              { key: "all", label: "Todos" },
              { key: "new", label: "Sin leer · " + unread.length },
              ...(user && canSchedule ? [{ key: "phone", label: "Recordatorios" }] : []),
            ]}
          />
          {filter === "phone" && user ? (
            <ReminderSettings user={user} groups={groups} offline={offline} />
          ) : (
            <>
              {seen && unread.length > 0 && (
                <GhostButton
                  label="Marcar todos como leídos"
                  onPress={() => {
                    explain("");
                    remember(items.map((i) => i.key));
                  }}
                />
              )}
              {error && <Text style={s.fine}>No se pudo guardar la lectura en el teléfono.</Text>}
              {!!example && (
                <Text accessibilityLiveRegion="polite" style={s.text}>
                  {example}
                </Text>
              )}
              {!rows.length && (
                <Card style={{alignItems:"center"}}>
                  <SomaMascot pose="coffee" size={104} />
                  <Text style={s.label}>{filter === "new" ? "Sin avisos por leer" : "Sin avisos recientes"}</Text>
                  <Text style={[s.text,{textAlign:"center"}]}>{filter === "new" ? "Puedes consultar los anteriores en Todos." : "Aquí verás vencimientos, comprobantes y solicitudes de préstamo."}</Text>
                </Card>
              )}
              {rows.slice(0, limit).map((item, i) => (
                <View key={filter + item.key} onLayout={({nativeEvent:{layout}}) => {
                  centers.current.set(item.key, layout.y + layout.height / 2);
                  viewport(range.current[0], range.current[1]);
                }}>
                  {(i === 0 || rows[i - 1].priority !== item.priority) && (
                    <View style={styles.section}><Eyebrow>{item.priority ? "Pagos por atender" : "Novedades"}</Eyebrow></View>
                  )}
                  <Item item={item} unread={!read.has(item.key)} onPress={() => visit(item)} />
                </View>
              ))}
              {rows.length > limit && <GhostButton label="Ver más" onPress={() => show(limit + 12)} />}
              {refresh && <GhostButton label="Actualizar actividad" onPress={refresh} />}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 14,
    borderBottomColor: brand.line, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  section: { marginBottom: 14 },
  dot: {
    position: "absolute", right: 0, top: 0, width: 13, height: 13, borderRadius: 7,
    borderWidth: 2, borderColor: brand.paper, backgroundColor: brand.forest,
  },
  due: { fontSize: 15, lineHeight: 21, fontWeight: "700", color: brand.forest },
});
