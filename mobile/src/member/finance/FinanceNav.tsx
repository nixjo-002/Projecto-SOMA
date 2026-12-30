import { SortableBar } from "../../components/SortableBar";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../../brand";
import Tap from "../../components/Tap";
import type { FinanceTab } from "../MemberFinance";
import { Sheet } from "./kit";
import type { MyFinance } from "./types";
import { s as ui } from "../ui";

export const financeTabs = [
  { id: "summary", label: "Resumen", icon: "pie-chart-outline" },
  { id: "movements", label: "Movimientos", icon: "swap-horizontal-outline" },
  { id: "plans", label: "Planificar", icon: "calendar-outline" },
  { id: "more", label: "Más", icon: "grid-outline" },
] as const;

export function FinanceNav({ data, tab, select, more, setMore }: {
  data: MyFinance; tab: FinanceTab; select: (tab: FinanceTab) => void;
  more: boolean; setMore: (visible: boolean) => void;
}) {
  const secondary = [
    ["loans", "Me deben", "people-outline", "Préstamos, abonos y cobros", true],
    ["interest", "Interés", "trending-up-outline", "Rendimiento de tu cuenta", !!data.overview_view?.interest],
    ["somaFund", "Fondos de SOMA", "business-outline", "Detalle por grupo y concepto", !!data.soma_fund_view?.count || !!data.linked_groups.length],
  ] as const;
  const active = tab === "goals" || tab === "agenda" ? "plans" : tab;
  const selected = secondary.some(([id]) => id === active);
  return (
    <>
      <SortableBar bar="finance" items={financeTabs} active={selected || more ? "more" : active}
        select={item => item.id === "more" ? setMore(true) : select(item.id)} style={styles.nav} tabStyle={styles.tab}>
        {(item, on) => (
          <>
            <View style={[styles.icon, on && styles.active]}>
              <Ionicons name={item.icon} size={22} color={on ? brand.finance : brand.muted} />
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, on && styles.on]}>{item.label}</Text>
          </>
        )}
      </SortableBar>
      {more ? <Sheet visible title="Más secciones" onClose={() => setMore(false)}>
        {secondary.map(([id, label, icon, description, visible]) => visible ? (
          <Tap key={id} accessibilityRole="button" accessibilityState={{ selected: active === id }} onPress={() => { setMore(false); select(id); }} style={styles.option}>
            <Ionicons name={icon} color={brand.finance} size={24} />
            <View style={{ flex: 1 }}><Text style={ui.label}>{label}</Text><Text style={ui.small}>{description}</Text></View>
            <Ionicons name={active === id ? "checkmark-circle" : "chevron-forward"} color={active === id ? brand.finance : brand.muted} size={20} />
          </Tap>
        ) : null)}
      </Sheet> : null}
    </>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", backgroundColor: "#fff", paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
  tab: { flex: 1, minHeight: 54, alignItems: "center", justifyContent: "center" },
  icon: { width: 48, height: 30, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  active: { backgroundColor: brand.finance + "15" },
  label: { textAlign: "center", fontSize: 12, fontWeight: "700", color: brand.muted },
  on: { color: brand.finance, fontWeight: "800" },
  option: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 58 },
});
