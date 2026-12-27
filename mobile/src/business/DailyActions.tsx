import { Text, View, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand, typography } from "../brand";
import { Card, s } from "../member/ui";
import { PurchaseRow } from "./PurchaseRow";
import type { dailyBrief } from "./dailyBrief";

type Props = {
  color: string;
  go: (key: string) => void;
  sell: () => void;
  order: () => void;
  canSell: boolean;
  canOrder: boolean;
  work: boolean;
  alerts: ReturnType<typeof dailyBrief>["alerts"];
};
export function DailyActions({ color, go, sell, order, canSell, canOrder, work, alerts }: Props) {
  const actions = [
    { label: "Vender", icon: "cash-outline", press: sell, visible: canSell },
    { label: "Tomar pedido", icon: "bag-add-outline", press: order, visible: canOrder },
    { label: "Preparar pedidos", icon: "restaurant-outline", press: () => go("order/work"), visible: work },
    { label: "Registrar compra", icon: "receipt-outline", press: () => go("purchases"), visible: true },
  ] as const;
  return (
    <>
      <View style={styles.grid}>
        {actions
          .filter((a) => a.visible)
          .map((a) => (
            <Tap key={a.label} accessibilityRole="button" style={styles.action} onPress={a.press}>
              <Ionicons name={a.icon} size={21} color={color} />
              <Text style={[typography.label, { color, flexShrink: 1 }]}>{a.label}</Text>
            </Tap>
          ))}
      </View>
      {!!alerts.length && (
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          {alerts.map((alert, i) => (
            <View key={alert.page}>
              {!!i && <View style={s.divider} />}
              <PurchaseRow
                icon={alert.icon}
                title={alert.title}
                hint={alert.hint}
                onPress={() => go(alert.page)}
              />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    flexDirection: "row",
    alignItems: "center",
    flexGrow: 1,
    flexBasis: "46%",
    minHeight: 60,
    backgroundColor: brand.surface,
    gap: 8,
    padding: 12,
    borderRadius: 16,
  },
});
