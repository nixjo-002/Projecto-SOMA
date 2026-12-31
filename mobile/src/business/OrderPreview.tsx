import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, space, typography } from "../brand";
import Tap from "../components/Tap";
import { Card, s } from "../member/ui";
import { todayEcuador } from "../member/finance/input";
import { ItemIcon } from "./ItemIcon";
import { money, type Workshop } from "./model";
import { labels, openOrder, paymentLabel, when, type Order } from "./orders";
import type { Task } from "./OrderSheet";
import { palette } from "./panelIdentity";
import { saleTotals } from "./sales";

import type { orderIndex } from "./navigation";

export function OrderPreview({
  index,
  order,
  data,
  open,
  groupedByDelivery = false,
}: {
  index: ReturnType<typeof orderIndex>;
  order: Order;
  data: Workshop;
  open: (task: Task) => void;
  groupedByDelivery?: boolean;
}) {
  const colors = palette(data.identity?.theme);
  const lines = order.cart ? index.carts.get(order.cart) ?? [order] : [order];
  const totals = saleTotals(lines);
  const plan = index.plans.get(order.quote) ?? data.olderPlans?.[order.quote];
  const same = lines.every((o) => o.status === order.status);
  const ready = same && order.status === "ready";
  const state = order.production?.counter ? "Venta inmediata" : same ? labels[order.status] : "En curso";
  const customer = index.names.get(order.customer) ?? "Sin nombre";
  const time = order.delivery.slice(11, 16);
  const dueDay = order.paymentDue;
  const today = data.cash?.today ?? todayEcuador();
  const action = order.cart ? "Ver venta completa" : order.production?.counter ? "Ver venta" : "Ver pedido";
  const caption =
    lines.length > 1
      ? lines.length + " productos · " + lines.map((l) => l.product).join(", ")
      : order.quantity + " × " + order.product;
  const start = !order.cart && openOrder(order) && !ready ? order.starts : null;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityHint={action}
      onPress={() => open(order.cart ? { kind: "sale", cart: order.cart } : { kind: "detail", order })}
    >
      <Card style={{ gap: space.medium }}>
        <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
          <Text style={[groupedByDelivery ? typography.title : typography.label, { color: colors.color }]}>
            {groupedByDelivery ? time : "Entrega · " + when(order.delivery)}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight, flexShrink: 1 }}>
            <Ionicons
              name={
                ready
                  ? "checkmark-circle"
                  : totals.cancelled
                    ? "close-circle-outline"
                    : order.status === "preparing"
                      ? "restaurant-outline"
                      : openOrder(order)
                        ? "calendar-outline"
                        : "checkmark-done"
              }
              color={ready ? brand.forest : colors.color}
              size={18}
            />
            <Text style={[s.label, { flexShrink: 1, color: ready ? brand.forest : colors.color }]}>
              {state}
            </Text>
          </View>
        </View>
        <View style={s.row}>
          <ItemIcon name={order.product} icon={plan?.product.icon} size={50} />
          <View style={{ flex: 1, gap: space.tight }}>
            <Text style={s.label}>{customer}</Text>
            <Text style={s.text} numberOfLines={2}>
              {caption}
            </Text>
            {start && (
              <Text style={s.small}>
                Inicio ·{" "}
                {start.slice(0, 10) === order.delivery.slice(0, 10) ? start.slice(11, 16) : when(start)}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" color={brand.muted} size={18} />
        </View>
        <View style={s.divider} />
        <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
          <Text style={s.text}>Total {money(totals.net)}</Text>
          {!totals.cancelled && (
            <Text style={[s.label, { color: totals.due > 0 ? colors.color : brand.forest }]}>
              {totals.due > 0 ? "Falta " + money(totals.due) : "Pagado"}
            </Text>
          )}
        </View>
        {!totals.cancelled && totals.due > 0 && (
          <>
            {totals.received > 0 && <Text style={s.small}>Recibido {money(totals.received)}</Text>}
            {!!dueDay && (
              <Text style={[s.label, { color: dueDay < today ? brand.danger : brand.muted }]}>
                {paymentLabel(dueDay, today)}
              </Text>
            )}
          </>
        )}
      </Card>
    </Tap>
  );
}
