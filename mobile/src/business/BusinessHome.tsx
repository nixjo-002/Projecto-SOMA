import { useEffect, useMemo, useState } from "react";
import { AppState, Text, View, StyleSheet, useWindowDimensions } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { SomaMascot } from "../components/SomaMascot";
import { Hero, Eyebrow, s } from "../member/ui";
import { PrimaryButton } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { labels, type Order } from "./orders";
import { longDay, weekdayLong } from "../member/format";
import { deliveryClock, deliveryDay, watchDelivery } from "./deliveryClock";
import { ItemIcon } from "./ItemIcon";
import { overview, sections } from "./navigation";
import type { Task } from "./OrderSheet";

type Props = { data: Workshop; go: (key: string) => void };
export function Directory({
  data,
  go,
  active,
  startOrder,
}: Props & { active?: string; startOrder?: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  const single = width / fontScale < 335;
  return (
    <>
      {sections(data).map((g) => (
        <View key={g.name} style={{ gap: 8 }}>
          <View style={styles.sectionHead}>
            <Eyebrow>{g.name}</Eyebrow>
            {startOrder && g.name === "Ventas" && data.orders.length > 0 && (
              <Tap accessibilityRole="button" style={styles.create} onPress={startOrder}>
                <Ionicons name="add-circle" color={brand.forest} size={19} />
                <Text style={styles.createText}>Nuevo pedido</Text>
              </Tap>
            )}
          </View>
          <View style={styles.grid}>
            {g.items.map(([key, label, icon], index) => {
              const selected = active === key;
              return (
                <Tap
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => go(key)}
                  style={[
                    styles.tile,
                    { flexBasis: single ? "100%" : "50%" },
                    index >= (single ? 1 : 2) && styles.rowLine,
                    !single && index % 2 === 1 && styles.columnLine,
                    selected && styles.selected,
                  ]}
                >
                  <Ionicons accessible={false} name={icon} size={23} color={brand.forest} />
                  <Text style={[s.label, { flex: 1 }]}>{label}</Text>
                </Tap>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}
function Delivery({
  data,
  order,
  open,
  today,
  late,
}: {
  data: Workshop;
  order: Order;
  open: (task: Task) => void;
  today: string;
  late: boolean;
}) {
  const customer = data.customers.find((c) => c.id === order.customer);
  const product =
    data.quotes.find((q) => q.id === order.quote)?.snapshot.product ??
    data.olderPlans?.[order.quote]?.product;
  const day = order.delivery.slice(0, 10);
  const date = deliveryDay(day, today);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityHint={order.cart ? "Ver venta completa" : "Ver pedido"}
      onPress={() => open(order.cart ? { kind: "sale", cart: order.cart } : { kind: "detail", order })}
      style={styles.delivery}
    >
      <View style={styles.schedule}>
        <Text accessibilityLiveRegion="polite" style={[s.small, styles.caption, late && styles.late]}>
          {late ? "Entrega atrasada" : "Próxima entrega"}
        </Text>
        <Text style={[s.label, late && styles.late]}>
          {date} · {order.delivery.slice(11)}
        </Text>
      </View>
      <View style={s.row}>
        {order.cart ? (
          <Ionicons name="bag-handle-outline" size={38} color={brand.forest} />
        ) : (
          <ItemIcon name={order.product} icon={product?.icon} size={50} />
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.title}>{customer?.name ?? "Pedido"}</Text>
          <Text style={s.text}>{order.cart ? "Venta conjunta" : order.quantity + " × " + order.product}</Text>
          {late ? (
            <Text style={[styles.status, styles.late]}>
              {order.cart ? "Revisar venta" : labels[order.status] + " · Revisar pedido"}
            </Text>
          ) : (
            !order.cart && (
              <Text style={styles.status}>
                {order.status === "confirmed"
                  ? "Inicio previsto " +
                    (order.starts.slice(0, 10) === day
                      ? ""
                      : "el " + longDay(order.starts.slice(0, 10), today) + " ") +
                    "a las " +
                    order.starts.slice(11)
                  : labels[order.status]}
              </Text>
            )
          )}
        </View>
        <Ionicons name="chevron-forward" size={20} color={brand.forest} />
      </View>
    </Tap>
  );
}

export function BusinessHome({
  data,
  go,
  open,
  startOrder,
}: Props & { startOrder: () => void; open: (task: Task) => void }) {
  const { count, next, due, setup } = useMemo(() => overview(data), [data]);
  const { width, fontScale } = useWindowDimensions();
  const [now, setNow] = useState(Date.now);
  const delivery = next?.delivery;
  const { today, late } = useMemo(() => deliveryClock(delivery, now), [delivery, now]);
  useEffect(() => {
    let stop = watchDelivery(delivery, setNow);
    const sub = AppState.addEventListener("change", (state) => {
      stop();
      if (state === "active") stop = watchDelivery(delivery, setNow);
    });
    return () => {
      sub.remove();
      stop();
    };
  }, [delivery]);
  const stacked = width / fontScale < 300 || money(due).length > 11;
  return (
    <>
      <View style={styles.summary}>
        <Hero dots={false} style={next && styles.joined}>
          <View style={s.row}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.date}>{setup ? "Primeros pasos" : weekdayLong(today)}</Text>
              <Text accessibilityRole="header" style={s.heroTitle}>
                {data.shop.name}
              </Text>
            </View>
            <SomaMascot pose={setup ? "notebook" : "calendar"} size={68} />
          </View>
          {!setup && (
            <View style={[styles.metrics, stacked && styles.stacked]}>
              <Tap
                accessibilityRole="button"
                accessibilityHint="Ver entregas"
                onPress={() => go("order")}
                style={[styles.metric, stacked ? styles.inlineMetric : { flex: 1 }]}
              >
                <Text style={s.heroText}>En curso</Text>
                <View style={s.row}>
                  <Text style={styles.figure}>{count}</Text>
                  <Ionicons name="chevron-forward" size={17} color={brand.goldSoft} />
                </View>
              </Tap>
              <View style={stacked ? styles.horizontal : styles.vertical} />
              <Tap
                accessibilityRole="button"
                accessibilityHint="Ver saldos pendientes"
                onPress={() => go("balances")}
                style={[styles.metric, stacked ? styles.inlineMetric : { flex: 1.45 }]}
              >
                <Text style={s.heroText}>Por cobrar</Text>
                <View style={s.row}>
                  <Text style={styles.figure}>{money(due)}</Text>
                  <Ionicons name="chevron-forward" size={17} color={brand.goldSoft} />
                </View>
              </Tap>
            </View>
          )}
          {setup && (
            <>
              <Text style={s.heroText}>
                Paso {setup.step} de {setup.total}
              </Text>
              <View style={s.row}>
                {Array.from({ length: setup.total }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      height: 5,
                      flex: 1,
                      borderRadius: 5,
                      backgroundColor: i < setup.step ? brand.goldSoft : brand.forestDeep,
                    }}
                  />
                ))}
              </View>
            </>
          )}
        </Hero>
        {next && <Delivery today={today} late={late} data={data} order={next} open={open} />}
      </View>
      {setup && <PrimaryButton label={setup.title} onPress={() => go(setup.key)} />}
      <Directory data={data} go={go} startOrder={startOrder} />
    </>
  );
}
const styles = StyleSheet.create({
  summary: { backgroundColor: "white", borderRadius: 24, overflow: "hidden" },
  joined: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 16 },
  date: { fontSize: 14, fontWeight: "600", color: brand.goldSoft },
  delivery: { paddingHorizontal: 18, paddingVertical: 16, gap: 10 },
  schedule: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
    rowGap: 4,
  },
  caption: { color: brand.muted, fontWeight: "700" },
  late: { color: "#A63821" },
  status: { fontSize: 14, lineHeight: 19, color: brand.forest, fontWeight: "600" },
  sectionHead: { ...s.row, justifyContent: "space-between", flexWrap: "wrap", rowGap: 0 },
  create: { ...s.row, gap: 5, minHeight: 46, paddingHorizontal: 4 },
  createText: { fontWeight: "700", fontSize: 15, color: brand.forest },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: 18,
    backgroundColor: "white",
    overflow: "hidden",
  },
  tile: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    borderColor: brand.line,
  },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth },
  columnLine: { borderLeftWidth: StyleSheet.hairlineWidth },
  selected: { backgroundColor: brand.goldWash },
  metrics: { flexDirection: "row", borderTopWidth: 1, borderColor: "#ffffff33", paddingTop: 12, gap: 18 },
  metric: { minHeight: 50, gap: 3, justifyContent: "center" },
  stacked: { flexDirection: "column", gap: 2, paddingTop: 4 },
  inlineMetric: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
  },
  vertical: { width: 1, backgroundColor: "#ffffff33" },
  horizontal: { height: 1, backgroundColor: "#ffffff33" },
  figure: { ...s.heroTitle, fontSize: 24, flexShrink: 1 },
});
