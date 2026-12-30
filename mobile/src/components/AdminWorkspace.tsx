import { nativeClosing,
  cashToolsPath,
  isCashTools,
  nativeSettings, nativeRoster, nativeReportSlug, nativeToolsTarget, nativePaymentTarget,
  groupPanels, groupTabs,
  groupPath,
  managementBackPath,
  managementLocation,
  managementPanels,
  nextManagementPage,
  samePanel,
  validManagementPath,
} from "../management";
import { PersonalList, PersonalDetail } from "../manage/NativePersonal";
import { accountId } from "../manage/personal";
import { NativeClock } from "../manage/NativeClock";
import { clockPath } from "../manage/clock";
import { NativeClosing } from "../manage/NativeClosing";
import { NativeUsers } from "../manage/NativeUsers";
import { NativeSettings } from "../manage/NativeSettings";
import { NativeRoster } from "../manage/NativeRoster";
import { NativeCapital } from "../manage/NativeCapital";
import { NativeReports } from "../manage/NativeReports";
import { NativePortfolio } from "../manage/NativePortfolio";
import { NativeTools } from "../manage/NativeTools";
import { ManagementHeader, ManagementNav } from "./ManagementNav";
import { ActionButton } from "./ActionButton";
import { InlineNotice } from "./InlineNotice";
import { Sheet } from "../member/finance/kit";
import { brand, typography } from "../brand";
import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { api, type Group, apiOrigin, type Session } from "../api";
import { useUpdates } from "./UpdateProvider";
import { DirectPayment } from "../manage/DirectPayment";
import ManagementView from "./ManagementView";
import { appUserAgent } from "../webPanel";
import AdminGroupsHome from "./AdminGroupsHome";
import NativeCash from "../manage/NativeCash";
import NativeServices from "../manage/NativeServices";
import NativeReceipts from "../manage/NativeReceipts";
import { useNativeCash } from "../manage/useNativeCash";
import Tap from "./Tap";

type Props = {
  session: Session;
  onLogout: () => Promise<void>;
  onSessionEnd: () => void;
  error?: string;
  busy: boolean;
};
export default function AdminWorkspace({
  session,
  onLogout,
  onSessionEnd,
  error,
  busy,
}: Props) {
  const params = useLocalSearchParams<{ workspace?: string }>();
  const target =
    params.workspace && validManagementPath(params.workspace)
      ? params.workspace
      : "/admin/groups";
  const [observed, setObserved] = useState<string | null>(null);
  const location = managementLocation(
    observed || apiOrigin + target,
    apiOrigin,
  );
  const [simulated, indicate] = useState(false);
  const [clockReturn, rememberClock] = useState("/admin/groups");
  const clock = location?.path === clockPath;
  const [more, setMore] = useState(false);
  const [logout, setLogout] = useState(false);
  const updates = useUpdates();
  // Solo una acción nativa inicia una sesión de navegación. Los enlaces internos
  // actualizan observed sin volver a enviar las credenciales ni desmontar el formulario.
  const [page, setPage] = useState({ target, revision: 0 });
  function navigate(path: string) {
    if (samePanel(location, path)) { setMore(false); return; }
    if (path === clockPath) rememberClock(location?.path ?? "/admin/groups");
    setObserved(apiOrigin + path);
    router.setParams({ workspace: path });
    setMore(false);
    setPage(previous => nextManagementPage(previous, location?.path, path));
  }
  const personal = location?.panel === "personal";
  const owner = personal ? accountId(location.path) : undefined;
  const nativeUsers = location?.path === "/admin";
  const nativeGroups = location?.path === "/admin/groups" || location?.path === "/admin/groups?view=manage";
  // Caja y los pagos directos comparten el formulario nativo.
  const [tool, setTool] = useState<{ back: () => void; nested: boolean } | null>(null);
  const toolBack = isCashTools(location) || location?.tab === "capital" || location?.tab === "reportes" || location?.tab === "prestamos" ? tool?.back : undefined;
  const cash = useNativeCash(location, session?.sessionId);
  // Los comprobantes de WhatsApp también son nativos (docs/app-nativa.md → «Comprobantes nativos»).
  const nativeReceipts = location?.panel === "receipts";
  const nativeServices = location?.panel === "services";
  const closing = nativeClosing(location);
  const settings = nativeSettings(location);
  const roster = nativeRoster(location);
  const capital = location?.tab === "capital" ? location.group : undefined;
  const reports = nativeReportSlug(location);
  const portfolio = location?.tab === "prestamos" && location.group;
  const tools = nativeToolsTarget(location);
  const payment = nativePaymentTarget(location);
  const native = personal || clock || !!closing || nativeUsers || !!settings || !!roster || !!capital || !!reports || !!portfolio || !!tools || !!payment || nativeServices || nativeGroups || cash.visible || nativeReceipts;
  const backPath = managementBackPath(location, null);
  const slug = location?.group;
  const [features, setFeatures] = useState<Group>();
  const configuring = location?.tab === "config";
  useEffect(() => {
    if (!slug) return;
    let current = true;
    api<Group[]>("groups", session).then(groups => {
      if (current) setFeatures(groups.find(group => group.slug === slug));
    }).catch(() => {});
    return () => { current = false; };
  }, [session, slug, configuring]);
  const loans = !!slug && features?.slug === slug && features.loansEnabled === true;
  const tabs = slug ? groupTabs(slug, loans) : managementPanels;
  const activeTab = location?.tab === "capital" ? "pagos" : location?.group ? location.tab : location?.panel;
  const detail = new URLSearchParams(location?.path.split("?")[1]);
  const title = toolBack && (tool?.nested || location?.tab === "prestamos" || location?.tab === "reportes") ? "Volver"
    : toolBack || (isCashTools(location) && detail.has("tool")) || location?.tab === "capital" ? "Volver a herramientas"
    : isCashTools(location) ? "Volver a Caja"
    : detail.has("profile") || detail.has("member")
    ? "Volver a " + (groupPanels.find(p => p.id === activeTab)?.label ?? "Miembros")
    : location?.group
    ? "Gestión del grupo"
    : nativeServices ? "Servicios"
    : location?.panel === "personal"
      ? "Gestión personal"
      : location?.panel === "receipts"
        ? "Comprobantes"
        : location?.panel === "users"
          ? "Usuarios"
          : "Grupos de ahorro";
  return (
    <View style={s.fill}>
      <ManagementHeader title={title}
        section={simulated ? "Simulación activa" : location?.group ? groupPanels.find(item => item.id === activeTab)?.label ?? "Administración" : "Administración"}
        back={backPath ? { label: title.startsWith("Volver") ? title : "Volver", onPress: toolBack ?? (() => navigate(backPath)) } : undefined}
        members={loans && activeTab !== "overview" ? () => navigate(groupPath(slug!, "overview")) : undefined}
        menu={() => setMore(true)} />
      {!!error && <View style={s.errorBox}><InlineNotice error>{error}</InlineNotice></View>}
      <NativeClock key={session.sessionId + String(clock)} session={session} visible={clock} close={() => navigate(clockReturn)} end={onSessionEnd} indicate={indicate} />
      {personal && (owner ? <PersonalDetail key={session.sessionId + owner} id={owner} session={session} navigate={navigate} end={onSessionEnd} /> : <PersonalList key={session.sessionId} session={session} navigate={navigate} end={onSessionEnd} />)}
      {nativeServices && <NativeServices key={session.sessionId} session={session} onSessionEnd={onSessionEnd} onGroup={slug => navigate(groupPath(slug, "config"))} />}
      {nativeUsers && <NativeUsers key={session.sessionId} session={session} end={onSessionEnd} />}
      {nativeGroups ? <AdminGroupsHome session={session} onOpen={navigate} onSessionEnd={onSessionEnd} /> : null}
      {cash.visible && location?.group ? (
        <NativeCash
          key={session.sessionId + ':' + location.group}
          session={session}
          slug={location.group}
          search={cash.search}
          onTools={(period) => navigate(cashToolsPath(location.group!, period))}
          refreshKey={cash.refreshKey} returnTo={cash.returnTo} remember={cash.remember}
          onSessionEnd={onSessionEnd}
        />
      ) : null}
      {nativeReceipts ? (
        <NativeReceipts
          session={session}
          refreshKey={0}
          onSessionEnd={onSessionEnd}
        />
      ) : null}
      {closing && <NativeClosing key={session.sessionId+location!.path} {...closing} session={session} end={onSessionEnd} close={()=>navigate(backPath!)} />}
      {settings && <NativeSettings route={location?.path} key={session.sessionId + settings} session={session} slug={settings} navigate={navigate} end={onSessionEnd} />}
      {roster && <NativeRoster key={session.sessionId + location!.path} session={session} target={roster} navigate={navigate} end={onSessionEnd} />}
      {capital && <NativeCapital key={session.sessionId + capital} session={session} slug={capital} end={onSessionEnd} />}
      {reports && <NativeReports key={session.sessionId + reports} session={session} slug={reports} navigate={navigate} end={onSessionEnd} />}
      {portfolio && <NativePortfolio key={session.sessionId + location!.path} session={session} slug={portfolio} review={location!.review} end={onSessionEnd} />}
      {tools && <NativeTools key={session.sessionId + tools.key} session={session} target={tools} navigate={navigate} end={onSessionEnd} />}
      {payment && <DirectPayment key={payment.key} target={payment} session={session} navigate={navigate} end={onSessionEnd} />}
      {!native && (
        <ManagementView
          session={session}
          key={session.sessionId + ":" + page.revision}
          target={page.target}
          requestKey="panel"
          onNavigate={setObserved}
          onSessionEnd={onSessionEnd}
          onCashTool={setTool}
          onRootBack={() => navigate(backPath || "/admin/groups")}
          userAgentSuffix={appUserAgent(updates.version)}
        />
      )}
      <ManagementNav tabs={tabs} active={activeTab} open={navigate} />
      <Sheet visible={more || logout} title={logout ? "¿Cerrar sesión?" : "Paneles de gestión"}
        busy={busy} pageKey={logout ? "logout" : "menu"}
        onClose={() => { setMore(false); setLogout(false); }}>
        {logout ? (
          <>
            <ActionButton label="Cerrar sesión" tone="danger" busy={busy}
              onPress={() => { setLogout(false); void onLogout(); }} />
            <ActionButton label="Continuar en SOMA" variant="text" disabled={busy} onPress={() => setLogout(false)} />
          </>
        ) : (
          <View>
            {managementPanels.map((item) => (
              <MenuItem
                key={item.id}
                icon={item.icon}
                label={
                  item.id === "personal" ? "Gestión personal" : item.label
                }
                onPress={() => navigate(item.path)}
              />
            ))}
            <MenuItem icon="cloud-download-outline" label="Actualizar aplicación" onPress={() => { setMore(false); void updates.check(); }} />
            <MenuItem
              icon="receipt-outline"
              label="Revisión de comprobantes"
              onPress={() => navigate("/admin/receipt-review")}
            />
            <MenuItem
              icon="time-outline"
              label={simulated ? "Reloj global · Simulación activa" : "Reloj global"}
              onPress={() => navigate(clockPath)}
            />
            <MenuItem
              icon="search-outline"
              label="Consulta de socios"
              onPress={() => {
                setMore(false);
                router.setParams({
                  mode: "consultas",
                  workspace: undefined,
                });
              }}
            />
            <MenuItem
              icon="log-out-outline"
              label="Cerrar sesión"
              onPress={() => {
                setMore(false);
                setLogout(true);
              }}
              danger
            />
            <Text style={s.version}>SOMA {updates.version}</Text>
          </View>
        )}
      </Sheet>
    </View>
  );
}
function MenuItem({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={s.menuRow}
    >
      <View style={[s.menuIcon, danger && s.dangerBg]}>
        <Ionicons
          name={icon}
          size={22}
          color={danger ? brand.danger : brand.forest}
        />
      </View>
      <Text style={[s.menuText, danger && s.dangerText]}>{label}</Text>
      <Ionicons name="chevron-forward" size={17} color={brand.muted} />
    </Tap>
  );
}
const s = StyleSheet.create({
  errorBox: { padding: 14 },
  fill: { flex: 1, backgroundColor: brand.paper },
  menuRow: { paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  menuIcon: { backgroundColor: brand.surface, padding: 11, borderRadius: 13 },
  menuText: { ...typography.label, flex: 1 },
  dangerBg: { backgroundColor: "#FBE7E3" },
  dangerText: { color: brand.danger },
  version: { ...typography.small, textAlign: "center", paddingTop: 18 },
});
