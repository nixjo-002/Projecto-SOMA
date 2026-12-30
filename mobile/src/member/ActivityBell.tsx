import { useNoticeHub, HubRows, HubSettings, type HubAccess } from "./NoticeHub";
import { GroupNotices } from "./GroupNotices";
import type { Session } from "../api";
import { feedback, SomaMascot } from "../components/SomaMascot";
import { useRef, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { readText, writeText } from "../offline/files";
import { activityFor, activityPath, parseRead, type Activity } from "./activity";
import { ReminderSettings } from "./ReminderSettings";
import { canSchedule } from "./reminders";
import type { PanelGroup } from "./panelGroups";
import { Card, Eyebrow, s } from "./ui";
import { GhostButton, Sheet, Chips } from "./finance/kit";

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
      accessibilityLabel={[
        unread ? "Sin leer" : "Leído",
        item.title,
        item.group.account?.label,
        item.group.name,
        item.at,
        item.detail,
      ]
        .filter(Boolean)
        .join(", ")}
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
        {item.target === "grupo" && item.group.card?.closeout ? (
          <SomaMascot
            pose="success"
            size={40}
            fallback={<Ionicons name={icon} color={brand.forest} size={22} />}
          />
        ) : (
          <Ionicons name={icon} color={brand.forest} size={22} />
        )}
        {unread && <View style={styles.dot} />}
      </View>
      <View style={{ gap: 3, flex: 1 }}>
        <Text style={[s.label, { fontWeight: unread ? "800" : "500" }]}>{item.title}</Text>
        <Text style={s.small}>
          {item.group.account ? item.group.account.label + " · " : ""}
          {item.group.name}{item.at ? " · " + item.at : ""}
        </Text>
        <Text style={[s.small, item.priority && styles.due]}>{item.detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={brand.muted} />
    </Tap>
  );
}

export function ActivityBell({
  groups,
  user,
  session,
  access,
  offline = false,
  refresh,
}: {
  groups: PanelGroup[];
  user?: string;
  session?: Session;
  access?: HubAccess;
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
  const hub = useNoticeHub(session, access, open, items, groups, offline);
  const total = unread.length + hub.extra.filter(hub.unread).length;
  const rows = filter === "history" ? [] : filter === "new" ? unread : items;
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
    if (user && seen && !read.has(item.key) && item.target === "grupo" && item.group.card?.closeout)
      feedback("close");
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
        accessibilityLabel={`Actividad, ${total} sin leer`}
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
        {seen && total > 0 && (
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
              {total > 99 ? "99+" : total}
            </Text>
          </View>
        )}
      </Tap>
      {open && (
        <Sheet
          visible
          fullHeight
          title="Notificaciones"
          subtitle={
            !user
              ? "Demostración · Datos ficticios"
              : offline
                ? "Última copia · Sin conexión"
                : "Tu actividad en SOMA"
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
              { key: "new", label: "Sin leer · " + total },
              ...(user ? [{ key: "history", label: "Historial" }] : []),
              ...(user && canSchedule ? [{ key: "phone", label: "Ajustes" }] : []),
            ]}
          />
          {filter === "phone" && user ? (
            <>
              <HubSettings user={user} hub={hub} catalog={access?.catalog} />
              {!!groups.length && <Eyebrow>Grupos</Eyebrow>}
              {session && !!groups.length && (
                <GroupNotices session={session} groups={groups} offline={offline} />
              )}
              {!!groups.length && <ReminderSettings user={user} groups={groups} offline={offline} />}
            </>
          ) : (
            <>
              {seen && total > 0 && filter !== "history" && (
                <GhostButton
                  label="Marcar todos como leídos"
                  onPress={() => {
                    explain("");
                    remember(items.map((i) => i.key));
                    hub.remember(hub.extra);
                  }}
                />
              )}
              {error && <Text style={s.fine}>No se pudo guardar la lectura en el teléfono.</Text>}
              {!!example && (
                <Text accessibilityLiveRegion="polite" style={s.text}>
                  {example}
                </Text>
              )}
              {user && <HubRows key={filter} hub={hub} filter={filter} close={() => set(false)} />}
              {filter !== "history" &&
                !hub.loading &&
                !rows.length &&
                !(filter === "new" ? total : hub.extra.length) && (
                  <Card style={{ alignItems: "center" }}>
                    <SomaMascot pose="coffee" size={104} />
                    <Text style={s.label}>
                      {filter === "new" ? "Sin avisos por leer" : "Sin avisos recientes"}
                    </Text>
                    <Text style={[s.text, { textAlign: "center" }]}>
                      {filter === "new"
                        ? "Puedes consultar los anteriores en Todos."
                        : "Aquí aparecerán las novedades de tus servicios."}
                    </Text>
                  </Card>
                )}
              {rows.slice(0, limit).map((item, i) => (
                <View
                  key={filter + item.key}
                  onLayout={({ nativeEvent: { layout } }) => {
                    centers.current.set(item.key, layout.y + layout.height / 2);
                    viewport(range.current[0], range.current[1]);
                  }}
                >
                  {(i === 0 || rows[i - 1].priority !== item.priority) && (
                    <View style={styles.section}>
                      <Eyebrow>{item.priority ? "Pagos por atender" : "Novedades"}</Eyebrow>
                    </View>
                  )}
                  <Item item={item} unread={!read.has(item.key)} onPress={() => visit(item)} />
                </View>
              ))}
              {rows.length > limit && <GhostButton label="Ver más" onPress={() => show(limit + 12)} />}
              {refresh && (
                <GhostButton
                  label="Actualizar actividad"
                  onPress={() => {
                    refresh();
                    hub.refresh();
                  }}
                />
              )}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 14,
    borderBottomColor: brand.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  section: { marginBottom: 14 },
  dot: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: brand.paper,
    backgroundColor: brand.forest,
  },
  due: { fontSize: 15, lineHeight: 21, fontWeight: "700", color: brand.forest },
});
