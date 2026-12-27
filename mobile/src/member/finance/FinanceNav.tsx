import React, { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../../brand";
import Tap from "../../components/Tap";
import type { FinanceTab } from "../MemberFinance";
import { Sheet } from "./kit";
import type { MyFinance } from "./types";
import { s as ui } from "../ui";

const primary = [
  ["summary", "Resumen"],
  ["movements", "Movimientos"],
  ["plans", "Planificar"],
] as const;

export function FinanceNav({ data, tab, select }: { data: MyFinance; tab: FinanceTab; select: (tab: FinanceTab) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 350;
  const [more, setMore] = useState(false);
  const secondary = [
    ["loans", "Me deben", "people-outline", "Préstamos, abonos y cobros", true],
    ["interest", "Interés", "trending-up-outline", "Rendimiento de tu cuenta", !!data.overview_view?.interest],
    ["somaFund", "Fondos de SOMA", "business-outline", "Detalle por grupo y concepto", !!data.soma_fund_view?.count || !!data.linked_groups.length],
  ] as const;
  const active = tab === "goals" || tab === "agenda" ? "plans" : tab;
  const selected = secondary.some(([id]) => id === active);
  return (
    <>
      <View style={styles.nav} accessibilityRole="tablist">
        {primary.map(([id, label]) => (
          <Tap key={id} accessibilityRole="tab" accessibilityState={{ selected: active === id }} onPress={() => select(id)}
            style={[styles.tab, compact ? styles.half : id === "movements" && { flex: 1.45 }, active === id && styles.active]}>
            <Text style={[styles.label, active === id && styles.on]}>{label}</Text>
          </Tap>
        ))}
        <Tap accessibilityRole="button" accessibilityLabel="Más secciones" accessibilityState={{ expanded: more, selected }} onPress={() => setMore(true)}
          style={[styles.tab, compact ? styles.half : { flex: 0.72 }, selected && styles.active]}>
          <Text style={[styles.label, selected && styles.on]}>Más</Text>
          <Ionicons name="chevron-down" color={selected ? brand.finance : brand.muted} size={14} />
        </Tap>
      </View>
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
  nav: { flexDirection: "row", flexWrap: "wrap", backgroundColor: "#fff", paddingHorizontal: 8, borderBottomWidth: 1, borderColor: brand.line },
  tab: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2, borderBottomWidth: 3, borderColor: "transparent" },
  half: { flex: 0, flexBasis: "50%" },
  active: { borderColor: brand.finance },
  label: { flexShrink: 1, textAlign: "center", fontSize: 14, fontWeight: "600", color: brand.muted },
  on: { color: brand.finance, fontWeight: "800" },
  option: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 58 },
});
