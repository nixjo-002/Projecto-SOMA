import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { money } from "./model";
import { marginLabel } from "./simulation";

export function AmountRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.caption}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}
export function InlineAction({
  label,
  onPress,
  back = false,
}: {
  label: string;
  onPress: () => void;
  back?: boolean;
}) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Ionicons
        name={back ? "arrow-undo-outline" : "swap-horizontal-outline"}
        size={19}
        color={brand.forest}
      />
      <Text style={styles.action}>{label}</Text>
    </Tap>
  );
}
export function FinancialSummary({
  sale,
  cost,
  goal,
  packaging,
}: {
  sale: number;
  cost: number;
  goal: number;
  packaging?: number;
}) {
  const profit = sale - cost;
  const margin = (profit * 100) / sale;
  const reached = profit * 100 >= goal * sale;
  return (
    <View style={styles.summary}>
      <View style={styles.row}>
        <Text style={styles.heading}>
          {profit < 0 ? "Pérdida estimada" : profit === 0 ? "Punto de equilibrio" : "Ganancia estimada"}
        </Text>
        <Text accessibilityLiveRegion="polite" style={[styles.total, profit < 0 && styles.negative]}>
          {money(Math.abs(profit))}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, margin))}%` }]} />
        {goal > 0 && <View style={[styles.marker, { left: `${goal}%` }]} />}
      </View>
      <View style={styles.row}>
        <Text style={[styles.margin, profit < 0 && styles.negative]}>Margen {marginLabel(margin, goal)}</Text>
        <View style={styles.goal}>
          <Ionicons
            name={reached ? "checkmark-circle" : "flag-outline"}
            color={reached ? brand.forest : brand.muted}
            size={16}
          />
          <Text style={styles.note}>Meta {goal} %</Text>
        </View>
      </View>
      <View style={styles.breakdown}>
        <AmountRow label="Venta total" value={money(sale)} />
        {packaging ? <AmountRow label="Costo total" value={money(cost)} /> : null}
        {packaging ? (
          <Text style={styles.note}>
            Producción {money(cost - packaging)} · Empaque {money(packaging)}
          </Text>
        ) : (
          <AmountRow label="Costo de producción" value={money(cost)} />
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  summary: { gap: 10, borderTopWidth: 1, borderTopColor: brand.line, paddingTop: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: 10,
    rowGap: 4,
  },
  heading: { fontFamily: display, fontSize: 18, color: brand.ink },
  total: { fontFamily: display, fontSize: 32, color: brand.forest, fontVariant: ["tabular-nums"] },
  track: { height: 6, backgroundColor: brand.line, borderRadius: 4, marginVertical: 2 },
  fill: { height: 6, borderRadius: 4, backgroundColor: brand.forest },
  marker: {
    position: "absolute",
    top: -4,
    width: 3,
    height: 14,
    backgroundColor: brand.gold,
    borderRadius: 2,
  },
  margin: { color: brand.forest, fontWeight: "600", fontSize: 15 },
  negative: { color: "#9B3824" },
  goal: { flexDirection: "row", alignItems: "center", gap: 5 },
  note: { fontSize: 14, color: brand.muted },
  breakdown: {
    gap: 10,
    marginTop: 8,
    paddingVertical: 15,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: brand.line,
  },
  caption: { fontSize: 15, color: brand.muted, lineHeight: 21 },
  value: { fontSize: 16, fontWeight: "600", color: brand.ink, fontVariant: ["tabular-nums"] },
  link: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  action: { fontSize: 16, fontWeight: "700", color: brand.forest, flexShrink: 1 },
});
