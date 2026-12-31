import { currentRevision, invalidateRecentReads } from "../offline/freshness";
import { createListMemory, ListMemory } from "./listMemory";
import { AdminInbox } from "../manage/AdminInbox";
import { target as noticeTarget, type Notice } from "../manage/inbox";
import { useTabPreferences } from "../components/TabPreferences";
import { adminLanding, type createTabReads, TabReads } from "../manage/tabReads";
import { GroupLists } from "../manage/GroupLists";
import { LoanSheetHost } from "../manage/LoanSheet";
import { useManagementBack } from "../manage/useManagementBack";
import { nativeClosing,
  isCashTools,
  nativeSettings, nativeRoster, nativeReportSlug, nativeToolsTarget, nativePaymentTarget,
  groupPanels, groupTabs,
  groupPath,
  managementBackPath,
  managementLocation,
  managementPanels,
  nativePortfolioSlug,
  samePanel,
  validManagementPath,
} from "../management";
import { BusinessWorkspace } from "../business/workspace/BusinessWorkspace";
import { PersonalList, PersonalDetail, type ManagedShop } from "../manage/NativePersonal";
import { accountId } from "../manage/personal";
import { NativeClock } from "../manage/NativeClock";
import { clockPath } from "../manage/clock";
import { NativeClosing } from "../manage/NativeClosing";
import { NativeUsers } from "../manage/NativeUsers";
import { NativeCapital } from "../manage/NativeCapital";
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
import { loadWithCopy } from "../offline/store";
import { type Group, apiOrigin, type Session } from "../api";
import { useUpdates } from "./UpdateProvider";
import { DirectPayment } from "../manage/DirectPayment";
import AdminGroupsHome from "./AdminGroupsHome";
import NativeServices from "../manage/NativeServices";
import NativeReceipts from "../manage/NativeReceipts";
import { useNativeCash } from "../manage/useNativeCash";
import Tap from "./Tap";

type Props = {
  reads: ReturnType<typeof createTabReads>;
  session: Session;
  onLogout: () => Promise<void>;
  onSessionEnd: () => void;
  error?: string;
  busy: boolean;
};
export default function AdminWorkspace({
  reads,
  session,
  onLogout,
  onSessionEnd,
  error,
  busy,
}: Props) {
  const params = useLocalSearchParams<{ workspace?: string }>();
  const { orders } = useTabPreferences();
  const lists = React.useMemo(() => createListMemory(JSON.stringify([session.user.id, session.sessionId])), [session.user.id, session.sessionId]);
  const [landing] = useState(() => adminLanding(orders));
  const target =
    params.workspace && validManagementPath(params.workspace)
      ? params.workspace
      : landing;
  const [observed, setObserved] = useState<string | null>(null);
  const location = managementLocation(
    observed || apiOrigin + target,
    apiOrigin,
  );
  const [area, selectArea] = useState<"finance" | "business">("finance");
  const [shop, enterShop] = useState<ManagedShop>();
  const businessSession = React.useMemo(() => shop ? { ...session, managedBusinessOwner: shop.id } : undefined, [session,shop]);
  const [simulated, indicate] = useState(false);
  const [clockReturn, rememberClock] = useState("/admin/groups");
  const clock = location?.path === clockPath;
  const [more, setMore] = useState(false);
  const [logout, setLogout] = useState(false);
  const updates = useUpdates();
  const [jump, setJump] = useState<{notice: Notice; key: number}>();
  const sequence = React.useRef(0);
  function fromNotice(notice: Notice) {
    const path = noticeTarget(notice);
    if (!path) return;
    invalidateRecentReads();
    navigate(path);
    setJump({ notice, key: ++sequence.current });
  }
  function navigate(path: string, group?: Group) {
    if (group) setFeatures(group);
    enterShop(undefined);
    setJump(undefined);
    if (samePanel(location, path)) { setMore(false); return; }
    if (path === clockPath) rememberClock(location?.path ?? "/admin/groups");
    reads.navigate(location?.group, location?.tab, path, session, area);
    setObserved(apiOrigin + path);
    router.setParams({ workspace: path });
    setMore(false);
  }
  const personal = location?.panel === "personal";
  const owner = personal ? accountId(location.path) : undefined;
  const nativeUsers = location?.path === "/admin";
  const nativeGroups = location?.path === "/admin/groups" || location?.path === "/admin/groups?view=manage";
  // Caja y los pagos directos comparten el formulario nativo.
  const cash = useNativeCash(location, session?.sessionId);
  // Los comprobantes de WhatsApp también son nativos (docs/app-nativa.md → «Comprobantes nativos»).
  const nativeReceipts = location?.panel === "receipts";
  const nativeServices = location?.panel === "services";
  const closing = nativeClosing(location);
  const settings = nativeSettings(location);
  const roster = nativeRoster(location);
  const capital = location?.tab === "capital" ? location.group : undefined;
  const reports = nativeReportSlug(location);
  const portfolio = nativePortfolioSlug(location);
  const tools = nativeToolsTarget(location);
  const payment = nativePaymentTarget(location);
  const native = personal || clock || !!closing || nativeUsers || !!settings || !!roster || !!capital || !!reports || !!portfolio || !!tools || !!payment || nativeServices || nativeGroups || cash.visible || nativeReceipts;
  const backPath = managementBackPath(location, null);
  useManagementBack(personal && shop ? () => enterShop(undefined) : backPath ? () => navigate(backPath) : undefined);
  const slug = location?.group;
  const [features, setFeatures] = useState<Group>();
  // Cambiar de pestaña no modifica las funciones habilitadas en el grupo.
  const groupRevision = currentRevision();
  useEffect(() => {
    if (!slug) return;
    let current = true;
    loadWithCopy<Group[]>("groups", session, "admin-groups", undefined, true).then(({ data: groups }) => {
      if (current && groupRevision === currentRevision()) setFeatures(groups.find(group => group.slug === slug));
    }).catch(() => {});
    return () => { current = false; };
  }, [session, slug, groupRevision]);
  if (personal && !owner && shop && businessSession) {
    return <BusinessWorkspace key={session.sessionId + shop.id} session={businessSession}
      managed={{ name:shop.name, close:()=>enterShop(undefined) }} />;
  }
  const loans = !!slug && features?.slug === slug && features.loansEnabled === true;
  const tabs = slug ? groupTabs(slug, loans) : managementPanels;
  const activeTab = location?.tab === "capital" ? "pagos" : location?.group ? location.tab : location?.panel;
  const detail = new URLSearchParams(location?.path.split("?")[1]);
  const title = (isCashTools(location) && detail.has("tool")) || location?.tab === "capital" ? "Volver a herramientas"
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
      <LoanSheetHost>
      <ManagementHeader title={title}
        section={simulated ? "Simulación activa" : location?.group ? groupPanels.find(item => item.id === activeTab)?.label ?? "Administración" : "Administración"}
        back={backPath ? { label: title.startsWith("Volver") ? title : "Volver", onPress: () => navigate(backPath) } : undefined}
        members={loans && activeTab !== "overview" ? () => navigate(groupPath(slug!, "overview")) : undefined}
        inbox={<AdminInbox key={session.sessionId} session={session} visit={fromNotice} />}
        menu={() => setMore(true)} />
      {!!error && <View style={s.errorBox}><InlineNotice error>{error}</InlineNotice></View>}
      <NativeClock key={session.sessionId + String(clock)} session={session} visible={clock} close={() => navigate(clockReturn)} end={onSessionEnd} indicate={indicate} />
      <ListMemory.Provider value={lists}>
      <TabReads.Provider value={reads}>
        {personal && (owner ? <PersonalDetail key={session.sessionId + owner} id={owner} session={session} navigate={navigate} end={onSessionEnd} /> : <PersonalList area={area} select={selectArea} enter={enterShop} key={session.sessionId} session={session} navigate={navigate} end={onSessionEnd} />)}
        {nativeServices && <NativeServices initialReview={jump?.notice.topic === "services" ? jump.notice.first : undefined} key={session.sessionId + jump?.key} session={session} onSessionEnd={onSessionEnd} onGroup={slug => navigate(groupPath(slug, "config"))} />}
        {nativeUsers && <NativeUsers key={session.sessionId} session={session} end={onSessionEnd} />}
        {nativeGroups ? <AdminGroupsHome session={session} onOpen={navigate} onSessionEnd={onSessionEnd} /> : null}
        <GroupLists loans={features && features.slug === slug ? !!features.loansEnabled : undefined} inboxCash={jump?.notice.topic === "cash" ? jump.key : undefined} location={location} session={session} cash={cash} navigate={navigate} end={onSessionEnd} />
      </TabReads.Provider>
      </ListMemory.Provider>
      {nativeReceipts ? (
        <NativeReceipts key={jump?.key} initialReview={jump?.notice.topic === "receipts" ? jump.notice.first : undefined}
          session={session}
          refreshKey={0}
          onSessionEnd={onSessionEnd}
        />
      ) : null}
      {closing && <NativeClosing key={session.sessionId+location!.path} {...closing} session={session} end={onSessionEnd} close={()=>navigate(backPath!)} />}
      {capital && <NativeCapital key={session.sessionId + capital} session={session} slug={capital} end={onSessionEnd} />}
      {tools && <NativeTools key={session.sessionId + tools.key} session={session} target={tools} navigate={navigate} end={onSessionEnd} />}
      {payment && <DirectPayment key={payment.key} target={payment} session={session} navigate={navigate} end={onSessionEnd} />}
      {!native && (
        <ActionButton label="Volver a grupos" onPress={() => navigate("/admin/groups")} />
      )}
      <ManagementNav bar={slug ? "manage" : "admin"} tabs={tabs} active={activeTab} open={navigate} />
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
      </LoanSheetHost>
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
