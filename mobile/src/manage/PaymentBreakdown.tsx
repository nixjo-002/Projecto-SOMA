import { StyleSheet, Text, View } from "react-native";
import { brand } from "../brand";
import { money } from "../member/format";
import { breakdown } from "./paymentSummary";

export function AmountRow({ label, value, total }: { label: string; value: string; total?: boolean }) {
  return (
    <View accessible style={[s.row, total && s.total]}>
      <Text style={[s.label, total && s.strong]}>{label}</Text>
      <Text style={[s.value, total && s.strong]}>{value}</Text>
    </View>
  );
}

export function PaymentBreakdown({ entries }: { entries: Parameters<typeof breakdown>[0] }) {
  const rows = breakdown(entries);
  if (!rows.length) return null;
  return (
    <View style={s.list}>
      {rows.map(([label, cents]) => (
        <AmountRow key={label} label={label} value={money(cents / 100)} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  list: { gap: 5 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 12, rowGap: 2 },
  label: { color: brand.muted, fontSize: 14, lineHeight: 20 },
  value: { color: brand.ink, fontSize: 15, lineHeight: 21, fontWeight: "600", fontVariant: ["tabular-nums"], marginLeft: "auto" },
  total: { paddingTop: 10, borderTopWidth: 1, borderColor: brand.line },
  strong: { color: brand.forestDeep, fontSize: 16, lineHeight: 23, fontWeight: "700" },
});
