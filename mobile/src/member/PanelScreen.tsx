import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Group } from "../api";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { usePanel } from "./MemberPanel";
import { OfflineBanner, ErrorBanner } from "./parts";
import { Screen, s } from "./ui";
import { managementAccess } from "./panelGroups";
import { homeSummary } from "./homeSummary";
import { money } from "./format";

export function PanelFrame({ title, children }: { title: string; children: React.ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: brand.paper }}>
      <StatusBar style="light" />
      <View style={{ backgroundColor: brand.forest, paddingTop: top + 6, paddingBottom: 8, paddingHorizontal: 16 }}>
        <Text accessibilityRole="header" style={{ fontFamily: display, fontSize: 22, color: "white", lineHeight: 44 }}>{title}</Text>
      </View>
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
      {!groups && !error && <Text style={s.text}>Consultando tus grupos…</Text>}
      {groups?.length === 0 && <Text style={s.text}>Todavía no estás en ningún grupo.</Text>}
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
  const { summaries, setRecent } = usePanel();
  const summary = summaries[group.id];
  const data = summary?.data;
  const payment = data && homeSummary(data);
  const loan = mode === "loan";
  const detail = loan ? "Ver cuotas del préstamo" :
    payment ? payment.label + (payment.amount === null ? "" : ` · ${money(payment.amount)}`) :
      summary === null ? "Resumen no disponible" : "Consultar grupo";
  function open() {
    setRecent(group.id);
    const path = `/socio/${group.slug}` as const;
    router.push(loan ? `${path}/prestamo` : mode === "payment" ? `${path}/pagos` : path);
  }
  return (
    <Tap accessibilityRole="button" onPress={open}
      style={[s.row, { padding: 16, borderRadius: 18, backgroundColor: "white" }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.small}>Ciclo {group.cycleYear}</Text>
        <Text style={s.label}>{group.name}</Text>
        <Text style={[s.text, !loan && payment?.overdue && { color: "#B42318" }]}>{detail}</Text>
        {!!summary?.savedAt && <Text style={s.small}>Copia del {new Date(summary.savedAt).toLocaleString("es-EC")}</Text>}
      </View>
      <Ionicons name="chevron-forward" color={brand.forest} size={21} />
    </Tap>
  );
}

export function GroupCard({ group }: { group: Group }) {
  const { offline } = usePanel();
  const access = managementAccess(group, offline);
  return (
    <View style={{ backgroundColor: "white", borderRadius: 18, overflow: "hidden" }}>
      <GroupRow group={group} />
      {access !== "hidden" && (
        <Tap
          accessibilityRole="button"
          accessibilityLabel={`Administrar ${group.name}${offline ? ", requiere internet" : ""}`}
          disabled={access === "offline"}
          onPress={() => router.push({ pathname: "/socio/administrar/[slug]", params: { slug: group.slug, name: group.name } })}
          style={[s.row, { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: brand.goldWash }]}
        >
          <Ionicons name="shield-checkmark-outline" size={21} color={brand.forest} />
          <Text style={[s.label, { flex: 1, color: brand.forest }]}>
            {offline ? "Administrar grupo requiere internet" : "Administrar grupo"}
          </Text>
          <Ionicons name={offline ? "cloud-offline-outline" : "chevron-forward"} size={20} color={brand.forest} />
        </Tap>
      )}
    </View>
  );
}
