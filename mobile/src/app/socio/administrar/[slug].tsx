import { AdminResults } from "../../../member/GroupResults";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { notifyGroupDenial, watchGroupDenials } from "../../../manage/groupAccess";
import { forgetCash } from "../../../offline/store";
import { invalidateRecentReads } from "../../../offline/freshness";
import { api, ApiError, apiOrigin, type Group } from "../../../api";
import { cashToolsPath, groupBackPath, groupPath, groupPanels, managementLocation, paymentPath } from "../../../management";
import NativeCash from "../../../manage/NativeCash";
import { useNativeCash } from "../../../manage/useNativeCash";
import { brand, display } from "../../../brand";
import ManagementView, { type ManagementHandle } from "../../../components/ManagementView";
import { appUserAgent } from "../../../webPanel";
import { useUpdates } from "../../../components/UpdateProvider";
import { useSession } from "../../../sessionContext";
import Tap from "../../../components/Tap";

// Administrador de UN grupo (docs/admin-de-grupo.md): un socio marcado «Admin» abre aquí el panel
// web de ese grupo con su propia sesión. Qué puede hacer lo decide el backend (y la web esconde lo
// demás: configuración y reloj en solo lectura); la app solo pone las cuatro pestañas y el «volver».
// Igual que la gestión principal, es UNA WebView viva y las pestañas navegan dentro de ella.
export default function GroupAdminScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useSession();
  const updates = useUpdates();
  const { slug, name } = useLocalSearchParams<{ slug: string; name?: string }>();
  const safeSlug = /^[a-zA-Z0-9-]{1,120}$/.test(slug ?? "") ? slug : "";
  const target = groupPath(safeSlug, "pagos");
  const [observed, setObserved] = useState(apiOrigin + target);
  const panel = useRef<ManagementHandle | null>(null);
  const location = managementLocation(observed, apiOrigin);
  // Solo su grupo: cualquier otra pantalla de gestión no cuenta como conocida.
  const ownGroup = (url: string) => managementLocation(url, apiOrigin)?.group === safeSlug;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/socio"));
  // La Caja se dibuja nativa (docs/app-nativa.md → «Caja nativa»); la WebView sigue viva detrás
  // para Miembros, Reportes, Configuración y para registrar cada pago.
  const cash = useNativeCash(location, session?.sessionId);

  const [access, setAccess] = useState<{ scope: string; state: "allowed" | "denied" | "unavailable" }>();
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
        else setAccess({ scope, state: "allowed" });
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

  if (!session || !safeSlug) return null;
  if (session.offline)
    return (
      <View style={[st.fill, st.center, { paddingTop: insets.top }]}>
        <Text style={st.offline}>Administrar el grupo necesita internet.</Text>
        <Tap accessibilityRole="button" onPress={back} style={st.retry}><Text style={st.retryText}>Volver</Text></Tap>
      </View>
    );
  const state = access?.scope === scope ? access.state : undefined;
  if (state !== "allowed") {
    return (
      <View style={[st.fill, st.center, { paddingTop: insets.top }]}>
        <Text accessibilityRole="alert" style={st.offline}>{state === "denied"
          ? "Ya no tienes acceso a la administración de este grupo."
          : state === "unavailable" ? "No se pudo verificar tu acceso." : "Verificando acceso al grupo…"}</Text>
        {state === "unavailable" && <Tap accessibilityRole="button" style={st.retry}
          onPress={() => { setAccess(undefined); setRetry(value => value + 1); }}><Text style={st.retryText}>Reintentar</Text></Tap>}
        <Tap accessibilityRole="button" onPress={back} style={st.retry}><Text style={st.retryText}>Volver a mi panel</Text></Tap>
      </View>
    );
  }
  function open(path: string) {
    setObserved(apiOrigin + path);
    panel.current?.go(path);
  }
  const parent = groupBackPath(location);
  const handleBack = parent ? () => open(parent) : back;
  const parentTab = parent ? new URLSearchParams(parent.split("?")[1]).get("tab") : null;
  const backLabel = location?.tab === "capital" ? "Volver a herramientas" : parent ? "Volver a " + groupPanels.find(panel => panel.id === parentTab)?.label : "Volver a mi panel";
  const pay = (memberId: string, intake?: string) => open(paymentPath(safeSlug, memberId, intake));
  return (
    <View style={st.fill}>
      <StatusBar style="light" />
      <View style={[st.header, { paddingTop: insets.top, minHeight: 64 + insets.top }]}>
        <Tap accessibilityRole="button" accessibilityLabel={backLabel} onPress={handleBack} style={st.iconButton} hitSlop={6}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </Tap>
        <View style={st.titleBox}>
          <Text style={st.eyebrow}>ADMINISTRAS ESTE GRUPO</Text>
          <Text style={st.title} numberOfLines={1}>{parent ? backLabel : name || "Gestión del grupo"}</Text>
        </View>
      </View>
      {cash.visible ? (
        <NativeCash search={cash.search} onTools={() => open(cashToolsPath(safeSlug))} session={session} slug={safeSlug} refreshKey={cash.refreshKey} returnTo={cash.returnTo} remember={cash.remember} onReview={(id) => open(groupPath(safeSlug, "pagos", id))} onPay={pay} onSessionEnd={end} />
      ) : null}
      {!parent && location?.tab === "reportes" && location.group && <AdminResults key={location.group} session={session} slug={safeSlug} />}
      <View style={cash.visible ? st.hidden : st.fill}>
        <ManagementView
          active={!cash.visible}
          session={session}
          target={target}
          requestKey={`group-admin-${safeSlug}`}
          onNavigate={setObserved}
          onSessionEnd={end}
          // Atrás dentro del pago de un socio vuelve a la Caja nativa, no fuera del grupo.
          onRootBack={handleBack}
          isKnownLocation={ownGroup}
          onGroupDenied={() => notifyGroupDenial(session, `manage/groups/${safeSlug}`)}
          userAgentSuffix={appUserAgent(updates.version)}
          panelRef={panel}
        />
      </View>
      <View style={[st.bottom, { paddingBottom: 5 + insets.bottom }]}>
        {groupPanels.map((item) => {
          const selected = (location?.tab === "capital" ? "pagos" : location?.tab) === item.id;
          return (
            <Tap key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }} onPress={() => open(groupPath(safeSlug, item.id))} style={st.bottomItem}>
              <View style={[st.navIcon, selected && st.navSelected]}>
                <Ionicons name={item.icon} size={22} color={selected ? brand.forest : "#6B776F"} />
              </View>
              <Text style={[st.navText, selected && st.activeText]}>{item.label}</Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1, backgroundColor: brand.paper },
  hidden: { display: "none" },
  center: { alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  offline: { fontSize: 17, color: "#172337", fontWeight: "700", textAlign: "center" },
  retry: { backgroundColor: "#1E4D2B", borderRadius: 14, paddingHorizontal: 22, paddingVertical: 13 },
  retryText: { color: "white", fontWeight: "800", fontSize: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: brand.forest, paddingHorizontal: 8, minHeight: 64 },
  iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  titleBox: { flex: 1, minWidth: 0 },
  eyebrow: { color: brand.gold, letterSpacing: 1.2, fontSize: 11, fontWeight: "800" },
  title: { color: "#FFFFFF", fontSize: 19, fontFamily: display },
  bottom: { flexDirection: "row", backgroundColor: "white", paddingTop: 5, borderTopWidth: 1, borderColor: brand.line },
  bottomItem: { flex: 1, minWidth: 0, minHeight: 53, alignItems: "center", justifyContent: "center", gap: 2 },
  navIcon: { borderRadius: 12, minWidth: 44, minHeight: 27, alignItems: "center", justifyContent: "center" },
  navSelected: { backgroundColor: brand.goldWash },
  navText: { color: "#6B776F", fontSize: 12, fontWeight: "700", textAlign: "center" },
  activeText: { color: brand.forest, fontWeight: "800" },
});
