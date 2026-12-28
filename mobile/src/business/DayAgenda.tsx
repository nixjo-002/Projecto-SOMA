import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { brand, control, space, typography } from "../brand";
import Tap from "../components/Tap";
import { GhostButton, Segmented, Sheet } from "../member/finance/kit";
import { weekdayLong } from "../member/format";
import { s } from "../member/ui";
import { deliveryDay } from "./deliveryClock";
import { dayPlan, dayWork, planTask, type Moment } from "./dayPlan";
import type { dailyBrief } from "./dailyBrief";
import { PurchaseRow } from "./PurchaseRow";
import { ItemIcon } from "./ItemIcon";
import { money, type Workshop } from "./model";
import type { Task } from "./OrderSheet";
import { Shopping } from "./WorkshopTimeline";

type Props = {
  data: Workshop;
  plan: ReturnType<typeof dayPlan>;
  brief: ReturnType<typeof dailyBrief>;
  go: (page: string) => void;
  open: (task: Task) => void;
};

function plannerIndex(data: Workshop) {
  const customers = new Map(data.customers.map((c) => [c.id, c.name]));
  const products = new Map(data.quotes.map((q) => [q.id, q.snapshot.product]));
  return { customers, products, olderPlans: data.olderPlans };
}

function ActionRow({
  item,
  today,
  index,
  open,
}: {
  item: Moment;
  today: string;
  index: ReturnType<typeof plannerIndex>;
  open: Props["open"];
}) {
  const { order, at, label, urgent, kind } = item;
  const delivery = kind === "delivery";
  const group = delivery && !!order.cart;
  const product = index.products.get(order.quote) ?? index.olderPlans?.[order.quote]?.product;
  const name = index.customers.get(order.customer) ?? "Pedido";
  const description = group
    ? item.lines + (item.lines === 1 ? " producto" : " productos")
    : order.quantity + " × " + order.product;
  const detail = delivery
    ? item.balance > 0
      ? "Por cobrar " + money(item.balance)
      : "Pagado"
    : "Entrega " +
      deliveryDay(order.delivery.slice(0, 10), today).toLowerCase() +
      " · " +
      order.delivery.slice(11);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityHint={group ? "Ver venta completa" : "Ver pedido"}
      onPress={() => open(planTask(item))}
      style={styles.action}
    >
      <View style={styles.when}>
        <Text style={[styles.kind, urgent && styles.late]}>
          {delivery && item.unfinished && !urgent ? "Entrega prevista" : label}
        </Text>
        <Text style={[styles.time, urgent && styles.late]}>
          {at.startsWith(today) ? "" : deliveryDay(at.slice(0, 10), today) + " · "}
          {at.slice(11)}
        </Text>
      </View>
      <View style={s.row}>
        {group ? (
          <Ionicons name="bag-handle-outline" size={40} color={brand.forest} />
        ) : (
          <ItemIcon name={order.product} icon={product?.icon} size={48} />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.label}>{delivery ? name : description}</Text>
          <Text style={typography.body}>{delivery ? description : name}</Text>
          {delivery && item.unfinished > 0 && (
            <Text style={styles.kind}>
              {group
                ? item.unfinished + " sin terminar"
                : order.status === "preparing"
                  ? "En preparación"
                  : "Falta preparar"}
            </Text>
          )}
          <Text style={typography.caption}>{detail}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={brand.forest} />
      </View>
    </Tap>
  );
}

function DayDetails({
  brief,
  plan,
  open,
  index,
  go,
  close,
}: Props & {
  index: ReturnType<typeof plannerIndex>;
  close: () => void;
}) {
  const [day, setDay] = useState<"today" | "tomorrow">(
    !plan.todayRows.length && plan.tomorrowRows.length ? "tomorrow" : "today",
  );
  const [limit, setLimit] = useState(8);
  const date = plan[day];
  const rows = day === "today" ? plan.todayRows : plan.tomorrowRows;
  const shopping = brief.shopping[date];
  const earlier = Object.values(brief.shopping).find(
    (d) => d.date < date && (d.buy.length || d.waiting.length),
  );
  const deliveries = rows.filter((item) => item.kind === "delivery");
  const balance = deliveries.reduce((sum, item) => sum + item.balance, 0);
  const work = dayWork(rows);
  const carry = rows.some((row) => row.at.slice(0, 10) < date);
  return (
    <Sheet visible fullHeight title="Agenda" onClose={close} pageKey={date}>
      <Segmented
        adaptive
        value={day}
        options={[
          { value: "today", label: "Hoy" },
          { value: "tomorrow", label: "Mañana" },
        ]}
        onChange={(value) => {
          setDay(value);
          setLimit(8);
        }}
      />
      <View style={{ gap: space.tight }}>
        <Text accessibilityRole="header" style={typography.title}>
          {weekdayLong(date)}
        </Text>
        {rows.length ? (
          <>
            <Text style={typography.body}>
              {work} {work === 1 ? "preparación" : "preparaciones"} · {deliveries.length}{" "}
              {deliveries.length === 1 ? "entrega" : "entregas"}
            </Text>
            {!!deliveries.length && (
              <Text style={styles.kind}>
                {balance
                  ? money(balance) + " pendientes en estos pedidos"
                  : "Todas las entregas están pagadas"}
              </Text>
            )}
            {carry && <Text style={typography.caption}>Incluye pendientes de días anteriores.</Text>}
          </>
        ) : (
          <Text style={typography.body}>Sin preparaciones ni entregas pendientes.</Text>
        )}
      </View>
      {earlier && (
        <GhostButton
          label={"Revisar pendientes del " + weekdayLong(earlier.date)}
          onPress={() => {
            close();
            go("purchases/" + earlier.date);
          }}
        />
      )}
      {shopping && (
        <Shopping
          key={date}
          list={shopping}
          go={(page) => {
            close();
            go(page);
          }}
        />
      )}
      <View>
        {rows.slice(0, limit).map((item) => (
          <View key={item.kind + item.order.quote} style={styles.divider}>
            <ActionRow
              item={item}
              today={plan.today}
              index={index}
              open={(task) => {
                close();
                open(task);
              }}
            />
          </View>
        ))}
        {rows.length > limit && <GhostButton label="Ver más" onPress={() => setLimit(limit + 8)} />}
      </View>
    </Sheet>
  );
}

export function DayAgenda({ data, plan, open, brief, go, all }: Props & { all: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const index = useMemo(() => plannerIndex(data), [data]);
  if (!plan.first) return null;
  const work = dayWork(plan.todayRows);
  const alert = brief.shoppingAlert;
  const upcoming = plan.todayRows.length + plan.tomorrowRows.length > 0;
  return (
    <View style={{ paddingHorizontal: space.page }}>
      <ActionRow item={plan.first} today={plan.today} index={index} open={open} />
      {alert && (
        <View style={styles.divider}>
          <PurchaseRow {...alert} onPress={() => go(alert.page)} />
        </View>
      )}
      <Tap
        accessibilityRole="button"
        accessibilityHint={upcoming ? "Consultar hoy y mañana" : "Consultar entregas futuras"}
        onPress={upcoming ? () => setExpanded(true) : all}
        style={styles.link}
      >
        <Ionicons name="calendar-outline" size={19} color={brand.forest} />
        <Text style={[styles.kind, { flex: 1 }]}>
          {upcoming ? "Ver agenda" : "Ver próximos pedidos"}
          {work > 0 ? " · " + work + (work === 1 ? " preparación hoy" : " preparaciones hoy") : ""}
        </Text>
        <Ionicons name="arrow-forward" size={18} color={brand.forest} />
      </Tap>
      {expanded && (
        <DayDetails
          brief={brief}
          go={go}
          data={data}
          plan={plan}
          open={open}
          index={index}
          close={() => setExpanded(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  action: { paddingVertical: space.medium, gap: space.small },
  when: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: space.small,
  },
  kind: { ...typography.label, color: brand.forest },
  time: { ...typography.label, fontVariant: ["tabular-nums"] },
  late: { color: brand.danger },
  divider: { borderTopWidth: 1, borderColor: brand.line },
  link: { ...s.row, minHeight: control.target, borderTopWidth: 1, borderColor: brand.line },
});
