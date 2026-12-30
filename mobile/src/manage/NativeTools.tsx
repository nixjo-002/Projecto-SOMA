import { GroupActivities } from "./GroupActivities";
import { CycleBalances } from "./CycleBalances";
import { CycleEditor } from "./CycleEditor";
import { NativeVouchers } from "./NativeVouchers";
import { useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import { GhostButton, FormError } from "../member/finance/kit";
import { money, periodName } from "../member/format";
import { cashToolsPath, groupPath, type nativeToolsTarget } from "../management";

const tools = {
  cycle: ["Crear cargos del ciclo", "calendar-outline"],
  fees: ["Revisar aportes", "wallet-outline"],
  admin: ["Cuotas de gestión", "briefcase-outline"],
  activity: ["Actividades del grupo", "balloon-outline"],
  capital: ["Consultar capital", "stats-chart-outline"],
  history: ["Historial de pagos", "receipt-outline"],
  events: ["Eventos y alertas", "notifications-outline"],
} as const;
const sections = [
  ["Cobros del grupo", ["cycle", "fees", "admin", "activity"], brand.forest, "#E7F2E9"],
  ["Financiamiento", ["capital"], brand.finance, "#E6F1F5"],
  ["Consultas", ["history", "events"], "#755623", brand.goldWash],
] as const;
type Tool = keyof typeof tools;
type Menu = { period: string; allowed: Record<Tool, boolean> };
type Entry = { id: string; type: string; occurredAt: string; title: string; subtitle: string; amount?: number };
type Props = {
  session: Session;
  target: NonNullable<ReturnType<typeof nativeToolsTarget>>;
  navigate: (path: string) => void;
  end: () => void;
};

export function NativeTools({ session, target, navigate, end }: Props) {
  const { slug, events, history, cycle, period } = target;
  const [menu, show] = useState<Menu>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [onEnd] = useState(() => end);
  const eventMonth = events && period && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) ? period : null;
  const root = "manage/groups/" + slug;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      navigate(events || history || cycle ? cashToolsPath(slug, period) : groupPath(slug, "pagos"));
      return true;
    });
    return () => sub.remove();
  }, [navigate, slug, events, history, cycle, period]);
  useEffect(() => {
    let live = true;
    if (cycle || history || eventMonth) return;
    api<Menu>(root + "/tools", session)
      .then((value) => {
        if (live) show(value);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) onEnd();
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [root, session, onEnd, attempt, eventMonth, history, cycle]);
  if (cycle === "activity") return <GroupActivities session={session} slug={slug} end={onEnd} />;
  if (cycle === "cycle") return <CycleEditor session={session} slug={slug} end={onEnd}
    close={() => navigate(cashToolsPath(slug, period))} />;
  if (cycle) return <CycleBalances session={session} slug={slug} period={period} admin={cycle === "management"} end={onEnd}
    manage={m => navigate(cashToolsPath(slug, m) + "&tool=" + (cycle === "management" ? "admin" : "fees"))} />;
  if (history) return <NativeVouchers session={session} slug={slug} end={onEnd} />;
  if (eventMonth)
    return (
      <Events
        root={root}
        session={session}
        month={eventMonth}
        end={onEnd}
        history={(m) => navigate(cashToolsPath(slug, m) + "&tool=history")}
      />
    );
  if (!menu)
    return (
      <View style={s.center}>
        {error ? (
          <>
            <FormError text={error} />
            <GhostButton
              label="Reintentar"
              onPress={() => {
                fail("");
                retry(attempt + 1);
              }}
            />
          </>
        ) : (
          <ActivityIndicator color={brand.forest} />
        )}
      </View>
    );
  const month =
    period && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period.slice(0, 4) === menu.period.slice(0, 4)
      ? period
      : menu.period;
  function open(key: Tool, selected = month) {
    navigate(
      key === "capital"
        ? "/admin/groups/" + slug + "?tab=capital&period=" + selected
        : cashToolsPath(slug, selected) + "&tool=" + (key === "fees" ? "contributions" : key === "admin" ? "management" : key),
    );
  }
  if (events)
    return <Events root={root} session={session} month={month} end={onEnd} history={(m) => open("history", m)} />;
  return (
    <ScrollView style={s.fill} contentContainerStyle={s.content}>
      <View style={s.banner}>
        <Text style={[typography.heading, s.light]}>Herramientas de Caja</Text>
        <Text style={s.month}>
          <Ionicons name="calendar-outline" size={16} /> {periodName(month)}
        </Text>
      </View>
      {sections.map(([label, keys, color, backgroundColor]) => {
        const visible = keys.filter((k) => menu.allowed[k]);
        return visible.length ? (
          <View key={label} style={s.section}>
            <Text style={typography.label}>{label}</Text>
            <View style={s.card}>
              {visible.map((key, i) => (
                <Tap
                  key={key}
                  accessibilityRole="button"
                  onPress={() => open(key)}
                  style={[s.row, i > 0 && s.line]}
                >
                  <View style={[s.icon, { backgroundColor }]}>
                    <Ionicons name={tools[key][1]} size={21} color={color} />
                  </View>
                  <Text style={[typography.label, s.fill]}>{tools[key][0]}</Text>
                  <Ionicons name="chevron-forward" size={17} color={brand.muted} />
                </Tap>
              ))}
            </View>
          </View>
        ) : null;
      })}
    </ScrollView>
  );
}

const date = new Intl.DateTimeFormat("es-EC", {
  timeZone: "America/Guayaquil",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
function Events({
  root,
  session,
  month,
  end,
  history,
}: {
  root: string;
  session: Session;
  month: string;
  end: () => void;
  history: (period: string) => void;
}) {
  const [selected, select] = useState(Number(month.slice(-2)));
  const period = month.slice(0, 5) + String(selected).padStart(2, "0");
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; items: Entry[]; error?: string }>();
  const key = period + ":" + attempt;
  const current = result?.key === key ? result : undefined;
  useEffect(() => {
    let live = true;
    api<Entry[]>(root + "/events/" + period, session)
      .then((items) => {
        if (!Array.isArray(items)) throw new Error("No se pudo leer el registro.");
        if (live) setResult({ key, items });
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else setResult({ key, items: [], error: e.message });
      });
    return () => {
      live = false;
    };
  }, [root, period, session, end, key]);
  return (
    <View style={s.fill}>
      <View style={s.heading}>
        <Text style={typography.heading}>Eventos y alertas</Text>
        <View style={s.bar}>
          <Tap
            style={s.arrow}
            accessibilityRole="button"
            accessibilityLabel="Mes anterior"
            disabled={selected === 1}
            onPress={() => select(selected - 1)}
          >
            <Ionicons name="chevron-back" size={23} color={selected === 1 ? brand.inactive : brand.forest} />
          </Tap>
          <Text style={[typography.label, s.fill, s.middle]}>{periodName(period)}</Text>
          <Tap
            style={s.arrow}
            accessibilityRole="button"
            accessibilityLabel="Mes siguiente"
            disabled={selected === 12}
            onPress={() => select(selected + 1)}
          >
            <Ionicons name="chevron-forward" size={23} color={selected === 12 ? brand.inactive : brand.forest} />
          </Tap>
        </View>
      </View>
      <FlatList
        key={period}
        data={current?.items ?? []}
        keyExtractor={(item) => item.type + item.id}
        onRefresh={() => retry(attempt + 1)}
        refreshing={!current && attempt > 0}
        contentContainerStyle={s.list}
        ListEmptyComponent={
          !current ? (
            <ActivityIndicator color={brand.forest} />
          ) : current.error ? (
            <>
              <FormError text={current.error} />
              <GhostButton label="Reintentar" onPress={() => retry(attempt + 1)} />
            </>
          ) : (
            <Text style={typography.body}>
              Sin eventos en {periodName(period)}. Los anticipos aparecen en el mes del comprobante.
            </Text>
          )
        }
        ListFooterComponent={
          <GhostButton label="Ver historial de pagos y anticipos" onPress={() => history(period)} />
        }
        renderItem={({ item }) => {
          const paid = item.type === "payment_full",
            partial = item.type === "payment_partial",
            deleted = item.type === "voucher_deleted";
          return (
            <View style={[s.card, s.row]}>
              <Ionicons
                name={paid ? "checkmark-circle" : partial ? "wallet" : deleted ? "trash-outline" : "alert-circle"}
                size={24}
                color={paid ? brand.forest : partial ? "#936215" : deleted ? brand.muted : brand.danger}
              />
              <View style={[s.fill, s.section]}>
                <Text style={typography.caption}>
                  {Number.isFinite(Date.parse(item.occurredAt))
                    ? date.format(new Date(item.occurredAt))
                    : "Fecha no disponible"}
                </Text>
                <Text style={typography.label}>{item.title}</Text>
                {!!item.subtitle && <Text style={typography.body}>{item.subtitle}</Text>}
                {item.amount != null && <Text style={typography.title}>{money(item.amount)}</Text>}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}
const s = StyleSheet.create({
  fill: { flex: 1 },
  arrow: { height: 48, width: 48, alignItems: "center", justifyContent: "center" },
  light: { color: brand.surface },
  middle: { textAlign: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  content: { padding: 16, gap: 20, paddingBottom: 32 },
  banner: { padding: 20, borderRadius: 22, backgroundColor: brand.forestDeep, gap: 8 },
  month: { color: brand.goldSoft, fontSize: 16, fontWeight: "600" },
  section: { gap: 6 },
  card: { borderRadius: 18, backgroundColor: brand.surface, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  icon: { height: 38, width: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
  heading: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  bar: { flexDirection: "row", alignItems: "center", gap: 4 },
  list: { gap: 10, padding: 16, paddingBottom: 32 },
});
