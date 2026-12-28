import { Text, View } from "react-native";
import { brand } from "../brand";
import { Bar, Dot, s } from "../member/ui";
import { money } from "./model";

export function Amount({
  label,
  value,
  color,
  strong,
  light,
}: {
  label: string;
  value: number;
  color?: string;
  strong?: boolean;
  light?: boolean;
}) {
  return (
    <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-between", rowGap: 4 }]}>
      <View style={[s.row, { maxWidth: "100%", gap: 7 }]}>
        {color && <Dot color={color} />}
        <Text style={[light ? s.heroText : s.text, { flexShrink: 1 }]}>{label}</Text>
      </View>
      <Text
        style={[
          strong ? s.title : s.label,
          { fontVariant: ["tabular-nums"] },
          value < 0 && { color: "#98351E" },
          light && { color: "white" },
        ]}
      >
        {money(value)}
      </Text>
    </View>
  );
}

// Las dos barras usan el mismo máximo, incluso al comparar varios días.
export function CashBars({
  incoming,
  outgoing,
  peak = Math.max(incoming, outgoing),
}: {
  incoming: number;
  outgoing: number;
  peak?: number;
}) {
  return (
    <>
      <Amount label="Entradas" value={incoming} color={brand.forest} />
      {peak > 0 && <Bar pct={(100 * incoming) / peak} color={brand.forest} track={brand.paper} height={6} />}
      <Amount label="Salidas" value={outgoing} color={brand.gold} />
      {peak > 0 && <Bar pct={(100 * outgoing) / peak} color={brand.gold} track={brand.paper} height={6} />}
    </>
  );
}
