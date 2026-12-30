import { ModuleHeader } from "../components/ModuleHeader";
import { useTabPreferences } from "../components/TabPreferences";
import { memberEntry } from "../tabOrder";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Group } from "../api";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { usePanel } from "./MemberPanel";
import { DataLoading, OfflineBanner, ErrorBanner } from "./parts";
import { Screen, s } from "./ui";
import { managementAccess } from "./panelGroups";
import { homeSummary } from "./homeSummary";
import { money } from "./format";

export function PanelFrame({ title, children }: { title: string; children: React.ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: brand.paper }}>
      <StatusBar style="light" />
      <ModuleHeader top={top} section="SOMA" title={title === "SOMA" ? "Inicio" : title}
        icon={title === "Mis grupos" ? "people-outline" : "home-outline"} />
      {children}
    </View>
  );
}

export function PanelStatus() {
  const { groups, error, savedAt } = usePanel();
  return (
    <>
      <OfflineBanner savedAt={savedAt} />
      <ErrorBanner text={error} />
      {!groups && !error && <DataLoading label="Consultando tus grupos…" />}
    </>
  );
}

export function PanelScreen({ title, children }: { title: string; children: React.ReactNode }) {
  const { refresh, refreshing } = usePanel();
  return (
    <PanelFrame title={title}>
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <PanelStatus />
        {children}
      </Screen>
    </PanelFrame>
  );
}

export function GroupRow({ group, mode = "group" }: { group: Group; mode?: "group" | "payment" | "loan" }) {
  const { orders } = useTabPreferences();
  const { summaries, setRecent } = usePanel();
  const summary = summaries[group.id];
  const data = summary?.data;
  const payment = data && homeSummary(data);
  const loan = mode === "loan";
  const detail = loan ? "Ver cuotas del préstamo" :
    payment ? payment.label :
      summary === null ? "Resumen no disponible" : "Consultar grupo";
  function open() {
    setRecent(group.id);
    const path = `/socio/${group.slug}` as const;
    router.push(loan ? `${path}/prestamo` : mode === "payment" ? `${path}/pagos` : memberEntry(group.slug, orders.member));
  }
  return (
    <Tap accessibilityRole="button" onPress={open}
      style={[s.row, { padding: 16, borderRadius: 18, backgroundColor: "white" }]}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: brand.goldWash, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={loan ? "business-outline" : mode === "payment" ? "wallet-outline" : "people-outline"} color={brand.forest} size={22} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.small}>Ciclo {group.cycleYear}</Text>
        <Text style={s.label}>{group.name}</Text>
        <Text style={[s.text, !loan && payment?.overdue && { color: "#B42318" }]}>{detail}</Text>
        {!loan && payment?.amount != null && (
          <Text style={{ fontFamily: display, fontSize: 21, color: payment.overdue ? "#B42318" : brand.forest }}>{money(payment.amount)}</Text>
        )}
        {!!summary?.savedAt && <Text style={s.small}>Copia del {new Date(summary.savedAt).toLocaleString("es-EC")}</Text>}
      </View>
      <Ionicons name="chevron-forward" color={brand.forest} size={21} />
    </Tap>
  );
}

export function GroupCard({ group }: { group: Group }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 350;
  const { orders } = useTabPreferences();
  const { offline, summaries, setRecent } = usePanel();
  const access = managementAccess(group, offline);
  const summary = summaries[group.id];
  const data = summary?.data;
  const close = data?.closeout;
  const payment = data && homeSummary(data);
  const ink = close ? brand.forestDeep : "white";
  const accent = close ? brand.forest : brand.goldSoft;
  const pending = close ? close.remaining : payment?.amount;
  const label = close ? "Por recibir" : payment?.label.split(" · ")[0];
  return (
    <View style={{ backgroundColor: "white", borderRadius: 22, borderWidth: 1, borderColor: brand.line, overflow: "hidden" }}>
      <Tap accessibilityRole="button" accessibilityHint="Abrir resumen del grupo" onPress={() => {
        setRecent(group.id);
        router.push(memberEntry(group.slug, orders.member));
      }}>
        <View style={{ backgroundColor: close ? "#E5EFE6" : brand.forest, padding: 18, gap: 12, overflow: "hidden" }}>
          {[132, 176, 220].map(size => (
            <View key={size} pointerEvents="none" style={{
              position: "absolute", right: 12 - size / 2, top: 18 - size / 2,
              width: size, height: size, borderRadius: size / 2, borderWidth: 1,
              borderColor: close ? "#1E4D2B16" : "#E9D9AE35",
            }} />
          ))}
          <View style={s.row}>
            <View style={{ backgroundColor: close ? "white" : brand.goldWash, borderRadius: 13, padding: 9 }}>
              <Ionicons name={close ? "checkmark-done" : "people"} size={22} color={brand.forest} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[s.eyebrow, { color: accent }]}>Ciclo {group.cycleYear}</Text>
              <Text style={[s.small, { color: ink }]}>{group.memberCount} {group.memberCount === 1 ? "socio" : "socios"}</Text>
            </View>
            <Ionicons name="arrow-forward-circle" size={32} color={ink} />
          </View>
          <Text style={{ fontFamily: display, fontSize: 21, lineHeight: 25, color: ink }}>{group.name}</Text>
        </View>
        {data ? (
          <View style={{ flexDirection: stacked ? "column" : "row", gap: 14, padding: 17 }}>
            <View style={{ flex: stacked ? undefined : 1, gap: 4 }}>
              <Text style={s.small}>{close ? "Recibido" : "Mi ahorro"}</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: display, fontSize: 22, color: brand.forest }}>
                {money(close ? close.paid : data.savings.saved)}
              </Text>
            </View>
            <View style={{ ...(stacked ? { height: 1 } : { width: 1 }), backgroundColor: brand.line }} />
            <View style={{ flex: stacked ? undefined : 1, gap: 4 }}>
              <Text style={s.small}>{close && !pending ? "Estado del cierre" : pending == null ? "Pagos" : label}</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: display, fontSize: pending ? 22 : 17, color: !close && payment?.overdue ? "#B42318" : brand.forestDeep }}>
                {close && !pending ? "Entregado" : pending == null ? "Al día" : money(pending)}
              </Text>
            </View>
          </View>
        ) : <Text style={[s.text, { padding: 16 }]}>{summary === null ? "Resumen no disponible" : "Consultar grupo"}</Text>}
        {!!summary?.savedAt && <Text style={[s.small, { paddingHorizontal: 17, paddingBottom: 12 }]}>Copia del {new Date(summary.savedAt).toLocaleString("es-EC")}</Text>}
      </Tap>
      {access !== "hidden" && (
        <Tap
          accessibilityRole="button"
          accessibilityLabel={`Administrar ${group.name}${offline ? ", requiere internet" : ""}`}
          disabled={access === "offline"}
          onPress={() => router.push({ pathname: "/socio/administrar/[slug]", params: { slug: group.slug, name: group.name } })}
          style={[s.row, { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: brand.line }]}
        >
          <Ionicons name="shield-checkmark" size={21} color="#967124" />
          <Text style={[s.label, { flex: 1, color: brand.forest }]}>
            {offline ? "Administrar grupo requiere internet" : "Administrar grupo"}
          </Text>
          <Ionicons name={offline ? "cloud-offline-outline" : "chevron-forward"} size={20} color={brand.forest} />
        </Tap>
      )}
    </View>
  );
}
