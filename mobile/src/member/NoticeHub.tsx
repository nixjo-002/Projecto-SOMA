import { currentRevision } from "../offline/freshness";
import { money as planPrice } from "../business/model";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { readText, writeText } from "../offline/files";
import type { Workshop } from "../business/model";
import type { MyFinance } from "./finance/types";
import { todayEcuador } from "./finance/input";
import { personalRequest } from "./personalRequest";
import { Card, Row, Eyebrow, s } from "./ui";
import { alertKeys, businessAlerts, financeAlerts, type AlertRow } from "./moduleAlerts";
import { history, securityKey, eventLabels, type DeviceEvent, type HistoryLine } from "./noticeHistory";
import { BackgroundSwitch, ModuleSwitches, QuietHours } from "./NoticeSettings";
import { ReminderSettings } from "./ReminderSettings";
import { canScheduleServices } from "./reminders";
import { renewalStatus, showRenewal } from "./renewals";
import type { ServiceCatalog, availableModules } from "./serviceNavigation";
import type { Activity } from "./activity";
import type { PanelGroup } from "./panelGroups";

export type HubAccess = { modules: ReturnType<typeof availableModules>; catalog?: ServiceCatalog };
type Snapshot = { scope: string; area: "business" | "finance"; rows: AlertRow[] };
type Entry = {
  key: string;
  title: string;
  source: string;
  detail: string;
  path?: string;
  file: string;
  ids: string[];
  scope?: string;
};
const format = (at: number) =>
  new Date(at).toLocaleString("es-EC", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const title = (snap: Snapshot) => (snap.area === "business" ? "Mi negocio" : "Finanzas personales");
const hubFile = "notice-read";
const logFile = "notice-history";
function parse<T>(raw: string | null): T[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}
export function useNoticeHub(
  session: Session | undefined,
  access: HubAccess | undefined,
  open: boolean,
  items: Activity[],
  groups: PanelGroup[],
  offline: boolean,
) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [devices, setDevices] = useState<DeviceEvent[]>([]);
  const [read, mark] = useState<Record<string, string[]>>({});
  const [log, save] = useState<HistoryLine[]>();
  const [failed, fail] = useState(false);
  const [loading, wait] = useState(false);
  const [revision, refresh] = useState(0);
  const user = session?.user.id;
  const finance = !!access?.modules.finanzas;
  const business = !!access?.modules.negocio;
  const catalog = access?.catalog;
  const shopId = catalog?.shopId;
  const version = useRef(0);
  const lastModules = useRef({ key: "", at: 0 });
  const lastSecurity = useRef({ at: 0, revision: -1 });
  useFocusEffect(
    useCallback(() => {
      if (!session || !user) return;
      let live = true;
      const id = ++version.current;
      async function load() {
        wait(open);
        fail(false);
        const errors = () => {
          if (live) fail(true);
        };
        const today = todayEcuador();
        const local = await readText(user!, logFile);
        if (!live) return;
        save((old) => old ?? parse<HistoryLine>(local));
        const moduleKey = JSON.stringify([session!.sessionId, user, finance, business, shopId, today, revision, currentRevision()]);
        const recent = lastModules.current.key === moduleKey && Date.now() - lastModules.current.at < 15000;
        const fetchModules = open && !offline && !recent;
        const [security, personal, shop] = await Promise.all([
          offline ||
          (lastSecurity.current.revision === revision && Date.now() - lastSecurity.current.at < 30000)
            ? undefined
            : api<DeviceEvent[]>("notifications/security", session!).catch(errors),
          fetchModules && finance
            ? api<MyFinance>(personalRequest(today.slice(0, 7)).path, session!).catch(errors)
            : undefined,
          fetchModules && business ? api<Workshop>("business", session!).catch(errors) : undefined,
        ]);
        if (!live) return;
        if (security) {
          lastSecurity.current = { revision, at: Date.now() };
          setDevices(security);
        }
        const next: Snapshot[] = [];
        if (finance) {
          const rows = personal
            ? financeAlerts(personal, today)
            : parse<AlertRow>(await readText(user!, "alerts-personal-rows"));
          if (personal) void writeText(user!, "alerts-personal-rows", JSON.stringify(rows)).catch(errors);
          if (rows.length) next.push({ area: "finance", scope: "personal", rows });
        }
        if (business && shop?.shop && (!shopId || shopId === shop.shop.id)) {
          next.push({
            area: "business",
            scope: "shop-" + shop.shop.id,
            rows: businessAlerts(shop, shop.stock.today ?? today),
          });
          void writeText(
            user!,
            "alerts-shop-" + shop.shop.id + "-rows",
            JSON.stringify(next[next.length - 1].rows),
          ).catch(errors);
        } else if (business && shopId && (!open || recent)) {
          const rows = parse<AlertRow>(await readText(user!, "alerts-shop-" + shopId + "-rows"));
          if (rows.length) next.push({ area: "business", scope: "shop-" + shopId, rows });
        }
        const files = [hubFile, ...next.map((x) => "alerts-" + x.scope + "-read")];
        const entries = await Promise.all(
          files.map(async (file) => [file, parse<string>(await readText(user!, file))] as const),
        );
        if (!live || id !== version.current) return;
        mark((old) => ({ ...old, ...Object.fromEntries(entries) }));
        if (fetchModules && (!finance || personal) && (!business || (shopId && shop?.shop?.id === shopId))) {
          lastModules.current = { key: moduleKey, at: Date.now() };
        }
        setSnapshots(next);
        wait(false);
      }
      void load().catch(() => {
        if (live) {
          fail(true);
          wait(false);
        }
      });
      return () => {
        live = false;
      };
    }, [session, user, finance, business, open, offline, revision, shopId]),
  );
  const extra = useMemo(() => {
    const result: Entry[] = [];
    for (const snap of snapshots) {
      if (snap.area === "business" ? !business || (shopId && snap.scope !== "shop-" + shopId) : !finance)
        continue;
      for (const row of snap.rows) {
        if (!row.ids.length) continue;
        const ids = alertKeys(row);
        result.push({
          key: snap.scope + "/" + ids.slice().sort().join(","),
          scope: snap.scope,
          source: title(snap),
          title: row.title,
          detail: (row.ids.length > 1 ? row.ids.length + " pendientes · " : "") + row.detail,
          path:
            snap.area === "finance"
              ? "/socio/finanzas?action=alert-" + row.key
              : "/socio/negocio?alert=" + encodeURIComponent(row.page),
          ids,
          file: "alerts-" + snap.scope + "-read",
        });
      }
    }
    for (const p of [...(catalog?.plans ?? []), ...(catalog?.offers ?? [])]) {
      if (!catalog || (!showRenewal(p) && !p.paused)) continue;
      const key = [
        "plan",
        p.plan,
        p.previous,
        p.ends,
        p.pending,
        p.paused,
        p.renewed,
        !!p.reason,
        p.days <= 0,
        p.days === 1,
      ].join("/");
      result.push({
        key,
        source: "Servicios",
        title: p.courtesyRenewed ? p.title + " · Cortesía renovada" : p.title + (p.trial && p.days > 0 ? "" : " · " + planPrice(p.cents) + (p.months === 1 ? " al mes" : " por " + p.months + " meses")),
        detail:
          p.reason && !p.pending ? "Revisa tu comprobante en Mis servicios" : renewalStatus(p, catalog.today),
        path: "/socio/perfil?service=" + encodeURIComponent(p.plan),
        file: hubFile,
        ids: [key],
      });
    }
    for (const d of devices) {
      const key = securityKey(d);
      result.push({
        key,
        source: "Seguridad",
        title: eventLabels[d.kind],
        detail: [d.device, format(Date.parse(d.at))].filter(Boolean).join(" · "),
        file: hubFile,
        ids: [key],
      });
    }
    return result;
  }, [snapshots, catalog, devices, finance, business, shopId]);
  const current = useMemo(() => {
    const at = 0;
    return [
      ...items.map((i) => ({
        key: i.key,
        title: i.title,
        source: "Grupos",
        at,
        group: i.group.id + "/" + (i.group.account?.id ?? ""),
      })),
      ...extra.map(({ key, title, source, scope }) => ({ key, title, source, scope, at })),
    ];
  }, [items, extra]);
  useEffect(() => {
    if (!log || !user || !current.length) return;
    const at = Date.now();
    const next = history(
      log,
      current.slice(0, 120).map((row) => ({ ...row, at })),
    );
    if (next[0]?.key === log[0]?.key) return;
    let live = true;
    void writeText(user, logFile, JSON.stringify(next))
      .then(() => {
        if (live) save(next);
      })
      .catch(() => fail(true));
    return () => {
      live = false;
    };
  }, [current, log, user]);
  const visible = new Set(current.map((i) => i.key));
  const permitted = new Set(
    groups.filter((g) => !g.account || g.notify).map((g) => g.id + "/" + (g.account?.id ?? "")),
  );
  const past = (log ?? []).filter(
    (i) =>
      !visible.has(i.key) &&
      (!i.group || permitted.has(i.group)) &&
      (!i.scope || snapshots.some((x) => x.scope === i.scope)),
  );
  const unread = (row: Entry) => row.ids.some((id) => !read[row.file]?.includes(id));
  function remember(rows: Entry[]) {
    if (!user) return;
    const next = { ...read };
    for (const file of new Set(rows.map((row) => row.file))) {
      const ids = rows.filter((r) => r.file === file).flatMap((r) => r.ids);
      next[file] = Array.from(new Set([...ids, ...(next[file] ?? [])])).slice(0, Math.max(500, ids.length));
      void writeText(user, file, JSON.stringify(next[file])).catch(() => fail(true));
    }
    mark(next);
  }
  return { extra, past, unread, remember, failed, loading, snapshots, refresh: () => refresh((n) => n + 1) };
}
type Hub = ReturnType<typeof useNoticeHub>;
export function HubRows({ hub, filter, close }: { hub: Hub; filter: string; close: () => void }) {
  const [limit, more] = useState(12);
  const past = filter === "history";
  const rows = past ? hub.past : hub.extra.filter((i) => filter !== "new" || hub.unread(i));
  return (
    <>
      {hub.loading && <Text style={s.small}>Actualizando avisos…</Text>}
      {hub.failed && <Text style={s.fine}>No se pudieron actualizar todos los avisos.</Text>}
      {past && !rows.length && (
        <Card>
          <Text style={s.label}>Sin avisos anteriores</Text>
        </Card>
      )}
      {rows.slice(0, limit).map((row, i) => {
        const old = "at" in row;
        const fresh = !old && hub.unread(row);
        return (
          <View key={row.key}>
            {rows[i - 1]?.source !== row.source && <Eyebrow>{row.source}</Eyebrow>}
            <Tap
              disabled={old}
              accessibilityRole={old ? "text" : "button"}
              style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: brand.line }}
              onPress={() => {
                if (old) return;
                hub.remember([row]);
                if (row.path) {
                  close();
                  router.push(row.path);
                }
              }}
            >
              <Row>
                <Ionicons
                  size={22}
                  color={brand.forest}
                  name={
                    old
                      ? "time-outline"
                      : row.source === "Seguridad"
                        ? "shield-checkmark-outline"
                        : row.source === "Mi negocio"
                          ? "storefront-outline"
                          : row.source === "Finanzas personales"
                            ? "wallet-outline"
                            : "briefcase-outline"
                  }
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[s.label, { fontWeight: fresh ? "800" : "500" }]}>{row.title}</Text>
                  <Text style={s.small}>{old ? "Visto en SOMA · " + format(row.at) : row.detail}</Text>
                </View>
                {fresh && (
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: brand.forest }} />
                )}
                {!old && row.path && <Ionicons name="chevron-forward" color={brand.muted} size={17} />}
              </Row>
            </Tap>
          </View>
        );
      })}
      {rows.length > limit && (
        <Text onPress={() => more((n) => n + 12)} style={s.label}>
          Ver más avisos
        </Text>
      )}
    </>
  );
}
export function HubSettings({ hub, user, catalog }: { hub: Hub; user: string; catalog?: ServiceCatalog }) {
  return (
    <>
      {Platform.OS === "android" && <BackgroundSwitch key={user} user={user} />}
      <QuietHours user={user} />
      {Platform.OS === "android" &&
        hub.snapshots.map((snap) => (
          <View key={snap.scope} style={{ gap: 8 }}>
            <Eyebrow>{title(snap)}</Eyebrow>
            <ModuleSwitches user={user} scope={snap.scope} area={snap.area} rows={snap.rows} />
          </View>
        ))}
      {canScheduleServices && !!catalog?.plans.length && (
        <ReminderSettings user={user} groups={[]} plans={catalog.plans} offline={false} />
      )}
    </>
  );
}
