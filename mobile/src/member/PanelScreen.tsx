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
import { homeSummary } from "./homeSummary";
import { money } from "./format";

export function PanelScreen({ title, children }: { title: string; children: React.ReactNode }) {
  const { top } = useSafeAreaInsets();
  const { groups, error, savedAt, refresh, refreshing } = usePanel();
  return (
    <View style={{ flex: 1, backgroundColor: brand.paper }}>
      <StatusBar style="light" />
      <View style={{ backgroundColor: brand.forest, paddingTop: top + 6, paddingBottom: 8, paddingHorizontal: 16 }}>
        <Text accessibilityRole="header" style={{ fontFamily: display, fontSize: 22, color: "white", lineHeight: 44 }}>{title}</Text>
      </View>
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <OfflineBanner savedAt={savedAt} />
        <ErrorBanner text={error} />
        {!groups && !error && <Text style={s.text}>Consultando tus grupos…</Text>}
        {groups?.length === 0 && <Text style={s.text}>Todavía no estás en ningún grupo.</Text>}
        {children}
      </Screen>
    </View>
  );
}

export function GroupRow({ group, mode = "group" }: { group: Group; mode?: "admin" | "group" | "payment" | "loan" }) {
  const { summaries, setRecent, offline } = usePanel();
  const summary = summaries[group.id];
  const data = summary?.data;
  const payment = data && homeSummary(data);
  const admin = mode === "admin";
  const loan = mode === "loan";
  const detail = admin ? `${group.memberCount} socios` : loan ? "Ver cuotas del préstamo" :
    payment ? payment.label + (payment.amount === null ? "" : ` · ${money(payment.amount)}`) :
      summary === null ? "Resumen no disponible" : "Consultar grupo";
  function open() {
    if (admin) {
      router.push({ pathname: "/socio/administrar/[slug]", params: { slug: group.slug, name: group.name } });
      return;
    }
    setRecent(group.id);
    const path = `/socio/${group.slug}` as const;
    router.push(loan ? `${path}/prestamo` : mode === "payment" ? `${path}/pagos` : path);
  }
  return (
    <Tap accessibilityRole="button" disabled={admin && offline} onPress={open}
      style={[s.row, { padding: 16, borderRadius: 18, backgroundColor: "white" }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.small}>Ciclo {group.cycleYear}</Text>
        <Text style={s.label}>{group.name}</Text>
        <Text style={[s.text, !admin && !loan && payment?.overdue && { color: "#B42318" }]}>{detail}</Text>
        {!admin && !!summary?.savedAt && <Text style={s.small}>Copia del {new Date(summary.savedAt).toLocaleString("es-EC")}</Text>}
      </View>
      <Ionicons name={admin && offline ? "cloud-offline-outline" : "chevron-forward"} color={brand.forest} size={21} />
    </Tap>
  );
}
