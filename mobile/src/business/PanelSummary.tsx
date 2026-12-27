import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import { brand, control, radius, space, typography } from "../brand";
import Tap from "../components/Tap";
import { BigMoney, s } from "../member/ui";
import { money } from "./model";
import { palette } from "./panelIdentity";

type Segment = { label: string; value: number; color: string };

export function Breakdown({ parts, light = false }: { parts: Segment[]; light?: boolean }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const text = light ? brand.surface : brand.ink;
  return (
    <View style={{ gap: space.medium }}>
      {!!total && (
        <View
          accessible={false}
          style={{ flexDirection: "row", height: space.small, borderRadius: space.small, overflow: "hidden" }}
        >
          {parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <View key={p.label} style={{ flex: p.value / total, backgroundColor: p.color }} />
            ))}
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.medium }}>
        {parts.map((p) => (
          <View key={p.label} style={{ gap: space.tight, flexGrow: 1 }}>
            <View style={{ flexDirection: "row", gap: space.tight, alignItems: "center" }}>
              <View
                style={{
                  height: space.small,
                  width: space.small,
                  borderRadius: space.tight,
                  backgroundColor: p.color,
                }}
              />
              <Text style={[typography.small, { color: text }]}>{p.label}</Text>
            </View>
            <Text style={[typography.label, { color: text, fontVariant: ["tabular-nums"] }]}>
              {money(p.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
export function PanelSummary({
  theme,
  label,
  total,
  parts,
  action,
}: {
  theme?: string;
  label: string;
  total: number;
  parts: Omit<Segment, "color">[];
  action?: { label: string; press: () => void };
}) {
  const colors = palette(theme);
  return (
    <View
      style={{
        backgroundColor: colors.color,
        borderRadius: radius.hero,
        padding: space.sheet,
        gap: space.medium,
      }}
    >
      <View style={{ gap: space.tight }}>
        <Text style={[s.eyebrow, { color: brand.surface }]}>{label}</Text>
        <BigMoney light value={total / 100} size={36} />
      </View>
      <Breakdown light parts={parts.map((p, i) => ({ ...p, color: i ? brand.gold : brand.surface }))} />
      {action && (
        <Tap
          onPress={action.press}
          accessibilityRole="button"
          style={[
            s.row,
            {
              minHeight: control.target,
              backgroundColor: colors.deep,
              paddingHorizontal: space.medium,
              borderRadius: radius.field,
            },
          ]}
        >
          <Ionicons name="time-outline" size={20} color={brand.surface} />
          <Text style={[typography.label, { flex: 1, color: brand.surface }]}>{action.label}</Text>
          <Ionicons name="chevron-forward" size={18} color={brand.surface} />
        </Tap>
      )}
    </View>
  );
}
export function QuickAction({
  label,
  hint,
  icon,
  press,
  theme,
}: {
  label: string;
  hint: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  press: () => void;
  theme?: string;
}) {
  const colors = palette(theme);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityHint={hint}
      onPress={press}
      style={{
        flexGrow: 1,
        flexBasis: "45%",
        padding: space.medium,
        borderRadius: radius.card,
        backgroundColor: brand.surface,
        gap: space.small,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Ionicons name={icon} color={colors.color} size={24} />
        <Ionicons name="arrow-forward" color={brand.muted} size={18} />
      </View>
      <Text style={typography.label}>{label}</Text>
    </Tap>
  );
}
