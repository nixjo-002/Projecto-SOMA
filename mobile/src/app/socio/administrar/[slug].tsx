import { createTabReads, TabReads } from "../../../manage/tabReads";
import { useManagementBack } from "../../../manage/useManagementBack";
import { nativeClosing, isCashTools, cashToolsPath, nativePortfolioSlug, samePanel, groupBackPath, groupPath, groupPanels, groupTabs, managementLocation, nativeSettings, nativeRoster, nativeReportSlug, nativeToolsTarget, nativePaymentTarget } from "../../../management";
import { NativeClosing } from "../../../manage/NativeClosing";
import { NativeSettings } from "../../../manage/NativeSettings";
import { NativeRoster } from "../../../manage/NativeRoster";
import { NativeCapital } from "../../../manage/NativeCapital";
import { NativeReports } from "../../../manage/NativeReports";
import { NativePortfolio } from "../../../manage/NativePortfolio";
import { NativeTools } from "../../../manage/NativeTools";
import React, { useCallback, useEffect, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ManagementHeader, ManagementNav } from "../../../components/ManagementNav";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { watchGroupDenials } from "../../../manage/groupAccess";
import { forgetCash } from "../../../offline/store";
import { invalidateRecentReads } from "../../../offline/freshness";
import { api, ApiError, apiOrigin, type Group } from "../../../api";
import NativeCash from "../../../manage/NativeCash";
import { useNativeCash } from "../../../manage/useNativeCash";
import { brand, typography } from "../../../brand";
import { DirectPayment } from "../../../manage/DirectPayment";
import { useSession } from "../../../sessionContext";
import { ActionButton } from "../../../components/ActionButton";

export default function GroupAdminScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useSession();
  const { slug, name } = useLocalSearchParams<{ slug: string; name?: string }>();
  const safeSlug = /^[a-zA-Z0-9-]{1,120}$/.test(slug ?? "") ? slug : "";
  const [reads] = useState(createTabReads);
  const target = groupPath(safeSlug, "pagos");
  const [observed, setObserved] = useState(apiOrigin + target);
  const requested = managementLocation(observed, apiOrigin);
  const location = requested?.group === safeSlug ? requested : managementLocation(apiOrigin + target, apiOrigin);
  const ownGroup = (url: string) => managementLocation(url, apiOrigin)?.group === safeSlug;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/socio"));
  // Caja y los pagos directos comparten el formulario nativo.
  const cash = useNativeCash(location, session?.sessionId);

  const [access, setAccess] = useState<{ scope: string; state: "allowed" | "denied" | "unavailable"; loans?: boolean }>();
  const scope = JSON.stringify([session?.user.id, session?.sessionId, safeSlug]);
  const [retry, setRetry] = useState(0);
  const end = useCallback(() => void signOut("Vuelve a ingresar."), [signOut]);
  useEffect(() => {
    if (!session || session.offline || !safeSlug) return;
    let active = true;
    let generation = 0;
    const deny = () => {
      if (!active) return;
      generation++;
      setAccess({ scope, state: "denied" });
      invalidateRecentReads();
      void forgetCash(session.user.id, safeSlug).catch(() => undefined);
    };
    const check = async () => {
      const id = ++generation;
      try {
        const groups = await api<Group[]>("groups", session);
        if (!active || generation !== id) return;
        if (!groups.some(group => group.slug === safeSlug && group.canManage === true)) deny();
        else setAccess({ scope, state: "allowed", loans: groups.find(group => group.slug === safeSlug)?.loansEnabled });
      } catch (error) {
        if (!active || generation !== id) return;
        if (error instanceof ApiError && error.status === 401) end();
        else if (error instanceof ApiError && error.status === 403) deny();
        else setAccess({ scope, state: "unavailable" });
      }
    };
    const unsubscribe = watchGroupDenials(session, safeSlug, deny);
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") void check();
    });
    void check();
    return () => { active = false; unsubscribe(); sub.remove(); };
  }, [session, safeSlug, scope, retry, end]);

  const state = access?.scope === scope ? access.state : undefined;
  const tabs = groupTabs(safeSlug, access?.loans === true);
  const open = (path: string) => {
    if (!session || !ownGroup(apiOrigin + path) || samePanel(location, path)) return;
    const tab = tabs.find(item => item.path === path);
    if (tab && tab.id !== location?.tab) reads.prepare(tab.id, safeSlug, session);
    else reads.clear();
    setObserved(apiOrigin + path);
  };
  const parent = groupBackPath(location);
  useManagementBack(state === "allowed" && !session?.offline && parent ? () => open(parent) : undefined);
  if (!session || !safeSlug) return null;
  if (session.offline)
    return (
      <View style={[st.fill, st.center, { paddingTop: insets.top }]}>
        <Text style={st.offline}>Administrar el grupo necesita internet.</Text>
        <ActionButton label="Volver" onPress={back} />
      </View>
    );
  if (state !== "allowed") {
    return (
      <View style={[st.fill, st.center, { paddingTop: insets.top }]}>
        <Text accessibilityRole="alert" style={st.offline}>{state === "denied"
          ? "Ya no tienes acceso a la administración de este grupo."
          : state === "unavailable" ? "No se pudo verificar tu acceso." : "Verificando acceso al grupo…"}</Text>
        {state === "unavailable" && <ActionButton label="Reintentar"
          onPress={() => { setAccess(undefined); setRetry(value => value + 1); }} />}
        <ActionButton label="Volver a mi panel" onPress={back} variant={state === "denied" ? "filled" : "text"} />
      </View>
    );
  }
  const handleBack = parent ? () => open(parent) : back;
  const parentTab = parent ? new URLSearchParams(parent.split("?")[1]).get("tab") : null;
  const backLabel = (isCashTools(location) && parent?.includes("view=tools")) || location?.tab === "capital" ? "Volver a herramientas" : parent ? "Volver a " + groupPanels.find(panel => panel.id === parentTab)?.label : "Volver a mi panel";
  const closing = nativeClosing(location);
  const settings = nativeSettings(location);
  const roster = nativeRoster(location);
  const capital = location?.tab === "capital" ? location.group : undefined;
  const reports = nativeReportSlug(location);
  const portfolio = nativePortfolioSlug(location);
  const tools = nativeToolsTarget(location);
  const payment = nativePaymentTarget(location);
  return (
    <View style={st.fill}>
      <StatusBar style="light" />
      <ManagementHeader top={insets.top} title={name || "Gestión del grupo"}
        section={parent ? backLabel : groupPanels.find(item => item.id === location?.tab)?.label ?? "Administración"}
        members={access?.loans && location?.tab !== "overview" ? () => open(groupPath(safeSlug, "overview")) : undefined}
        back={{ label: backLabel, onPress: handleBack }} />
      <TabReads.Provider value={reads}>
        {cash.visible ? (
          <NativeCash search={cash.search} onTools={(period) => open(cashToolsPath(safeSlug, period))} session={session} slug={safeSlug} refreshKey={cash.refreshKey} returnTo={cash.returnTo} remember={cash.remember} onSessionEnd={end} />
        ) : null}
        {payment && payment.slug === safeSlug && <DirectPayment key={payment.key} target={payment} session={session} navigate={open} end={end} />}
        {closing && <NativeClosing key={session.sessionId+location!.path} {...closing} session={session} end={end} close={()=>open(parent!)} />}
        {settings && settings === safeSlug && <NativeSettings route={location?.path} key={session.sessionId + settings} session={session} slug={settings} navigate={open} end={end} />}
        {roster && roster.slug === safeSlug && <NativeRoster key={session.sessionId + location!.path} session={session} target={roster} navigate={open} end={end} />}
        {capital && capital === safeSlug && <NativeCapital key={session.sessionId + capital} session={session} slug={capital} end={end} />}
        {reports && reports === safeSlug && <NativeReports key={session.sessionId + reports} session={session} slug={reports} navigate={open} end={end} />}
        {portfolio && portfolio === safeSlug && <NativePortfolio key={session.sessionId + location!.path} session={session} slug={portfolio} review={location!.review} end={end} />}
        {tools && tools.slug === safeSlug && <NativeTools key={session.sessionId + tools.key} session={session} target={tools} navigate={open} end={end} />}
        {!cash.visible && !closing && !settings && !roster && !capital && !reports && !portfolio && !payment && !tools && (
          <ActionButton label="Volver a Caja" onPress={() => open(groupPath(safeSlug, "pagos"))} />
        )}
      </TabReads.Provider>
      <ManagementNav bottom={insets.bottom} active={location?.tab === "capital" ? "pagos" : location?.tab} tabs={tabs} open={open} />
    </View>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1, backgroundColor: brand.paper },
  center: { alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  offline: { ...typography.title, textAlign: "center" },
});
