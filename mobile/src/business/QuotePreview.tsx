import { quoteCosts } from "./quoteCosts";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, control, radius, space, typography } from "../brand";
import { Bar, Card, s } from "../member/ui";
import Tap from "../components/Tap";
import { ItemIcon } from "./ItemIcon";

import { palette } from "./panelIdentity";
import { money, type Workshop } from "./model";
import { quoteComparison } from "./quoteComparison";

export function QuotePreview({
  quote,
  theme,
  details,
  reprice,
  action,
  disabled,
  proceed,
}: {
  quote: Workshop["quotes"][number];
  theme?: string;
  details: () => void;
  reprice?: (price: number) => void;
  action: string;
  disabled: boolean;
  proceed: () => void;
}) {
  const q = quote.snapshot;
  const colors = palette(theme);
  const { cost, profit, partial } = quoteCosts(q);
  const { loss, minimum, salePercent, costPercent } = quoteComparison({ sale: q.sale, cost, quantity: q.quantity });
  return (
    <Card style={{ gap: space.medium }}>
      <Tap
        accessibilityRole="button"
        accessibilityHint="Ver desglose de la cotización"
        onPress={details}
        style={s.row}
      >
        <ItemIcon icon={q.product.icon} name={q.product.name} size={54} />
        <View style={{ flex: 1, gap: space.tight }}>
          <Text style={s.small}>
            {q.client && q.client + " · "}{new Date(quote.created_at).toLocaleDateString("es-EC")} · Producto v{q.product.revision ?? 1}
          </Text>
          <Text style={s.label}>
            {q.quantity} × {q.product.name}
          </Text>
          <Text style={s.small}>{money(q.price)} c/u · Ver desglose</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.color} />
      </Tap>
      <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
        <Text style={[s.label, { color: loss ? brand.danger : colors.color }]}>
          {loss ? "Pérdida prevista" : profit ? "Ganancia prevista" : "Sin ganancia"}
        </Text>
        <Text style={[typography.title, { color: loss ? brand.danger : colors.color }]}>
          {money(Math.abs(profit))}
        </Text>
      </View>
      <View style={{ gap: space.small }}>
        {[
          { label: "Venta", value: q.sale, percent: salePercent, color: colors.color },
          { label: "Costo", value: cost, percent: costPercent, color: brand.gold },
        ].map((line) => (
          <View key={line.label} style={{ gap: space.tight }}>
            <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
              <Text style={s.text}>{line.label}</Text>
              <Text style={s.label}>{money(line.value)}</Text>
            </View>
            <Bar pct={line.percent} color={line.color} track={brand.line} height={space.small} />
          </View>
        ))}
      </View>
      {partial && (
        <Text style={s.small}>
          Si aprovechas {q.spare === 1 ? "la porción restante" : "las " + q.spare + " porciones restantes"}.
          {" "}Preparar todo y entregar este pedido cuesta {money(q.cost)}.
        </Text>
      )}
      {loss && (
        <Text style={s.small}>Con estos costos, necesitas cobrar al menos {money(minimum)} por unidad.</Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.small }}>
        {loss && reprice && !q.extra && minimum <= 10000000 && (
          <Tap
            accessibilityRole="button"
            onPress={() => reprice(minimum)}
            style={{
              flexGrow: 1,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: space.medium,
              minHeight: control.target,
              backgroundColor: colors.color,
              borderRadius: radius.field,
            }}
          >
            <Text style={[s.label, { color: brand.surface }]}>Probar {money(minimum)}</Text>
          </Tap>
        )}
        <Tap
          accessibilityRole="button"
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={proceed}
          style={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: space.medium,
            minHeight: control.target,
            backgroundColor: disabled ? brand.line : loss ? brand.paper : colors.wash,
            borderRadius: radius.field,
          }}
        >
          <Text style={[s.label, { color: disabled ? brand.muted : colors.deep }]}>{action}</Text>
        </Tap>
      </View>
    </Card>
  );
}
