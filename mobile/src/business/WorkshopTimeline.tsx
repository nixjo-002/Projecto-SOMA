import { useEffect, useMemo, useState } from "react";
import { AppState, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { todayEcuador } from "../member/finance/input";
import { GhostButton } from "../member/finance/kit";
import { longDay, weekdayLong } from "../member/format";
import { Card, Empty, s } from "../member/ui";
import { ItemIcon } from "./ItemIcon";
import * as Clipboard from "expo-clipboard";
import { netPurchases, shoppingList } from "./inventory";
import { money, type Workshop } from "./model";
import type { Task } from "./OrderSheet";
import type { Order } from "./orders";
import { nextWorkChange, type productionDays, visibleDays, workStatus } from "./workshopSchedule";

export function Shopping({ list }: { list: Workshop["purchases"][string] }) {
  const [expanded, toggle] = useState(false);
  const [feedback, setFeedback] = useState("");
  async function copy() {
    try {
      const ok = await Clipboard.setStringAsync(shoppingList(list));
      setFeedback(ok ? "Lista copiada por proveedor" : "No se pudo copiar la lista");
    } catch {
      setFeedback("No se pudo copiar la lista");
    }
  }
  const covered = list.items.every((i) => !i.packs);
  return (
    <View style={{ gap: 8 }}>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => {
          setFeedback("");
          toggle(!expanded);
        }}
        style={styles.shopping}
      >
        <Ionicons
          name={covered ? "checkmark-circle-outline" : "cart-outline"}
          size={21}
          color={brand.forest}
        />
        <Text style={[s.label, { flex: 1 }]}>{covered ? "Insumos cubiertos" : "Por comprar"}</Text>
        {!covered && <Text style={s.label}>{money(list.total)}</Text>}
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={brand.forest} />
      </Tap>
      {expanded && (
        <>
          <Text style={s.small}>
            Para {list.count} {list.count === 1 ? "preparación sin iniciar" : "preparaciones sin iniciar"}.
            Incluye existencias y compras previstas de días anteriores. No descuenta preparaciones guardadas.
          </Text>
          {list.items.map((item) => (
            <View key={item.id} style={styles.line}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.label}>
                  {item.name} · {item.supplier}
                </Text>
                <Text style={s.small}>
                  Con merma · {item.gross} {item.unit}
                </Text>
                {!!item.packs && (
                  <Text style={s.text}>
                    {item.packs} × {item.size} {item.unit}
                  </Text>
                )}
              </View>
              <Text style={s.label}>{item.packs ? money(item.cost) : "Cubierto"}</Text>
            </View>
          ))}
          {!covered && <GhostButton label="Copiar faltantes por proveedor" onPress={copy} />}
          {!!feedback && (
            <Text accessibilityLiveRegion="polite" style={s.small}>
              {feedback}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

export function useScheduleTime(lines: Order[]) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const time = Date.now();
      setNow(time);
      timer = setTimeout(refresh, nextWorkChange(lines, time) - time);
    }
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      clearTimeout(timer);
      if (state === "active") refresh();
    });
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, [lines]);
  return now;
}

export function WorkshopTimeline({
  data,
  days,
  lines,
  open,
}: {
  data: Workshop;
  days: ReturnType<typeof productionDays>;
  lines: Order[];
  open: (task: Task) => void;
}) {
  const [limit, more] = useState(8);
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 330;
  const purchases = useMemo(() => netPurchases(data), [data]);
  const clients = useMemo(() => new Map(data.customers.map((c) => [c.id, c.name])), [data.customers]);
  const products = useMemo(() => new Map(data.quotes.map((q) => [q.id, q.snapshot.product])), [data.quotes]);
  const visibleLines = useMemo(() => lines.slice(0, limit), [lines, limit]);
  const now = useScheduleTime(visibleLines);
  const today = todayEcuador(new Date(now));
  if (!days.length)
    return (
      <Empty
        pose="notebook"
        title="Taller al día"
        text="Aquí verás los pedidos confirmados y los que estás preparando. Los pedidos listos se consultan en Entregas."
      />
    );
  const next = visibleLines.find((o) => o.status === "confirmed" && workStatus(o, now).upcoming);
  return (
    <>
      {visibleDays(days, limit).map(({ day, lines: orders, minutes, visible }) => {
        const date =
          day === today
            ? "Hoy · " + longDay(day, today)
            : weekdayLong(day) + (day.slice(0, 4) !== today.slice(0, 4) ? " de " + day.slice(0, 4) : "");
        return (
          <Card key={day} style={styles.day}>
            <View style={{ gap: 4 }}>
              <Text accessibilityRole="header" style={s.title}>
                {date}
              </Text>
              <Text style={s.small}>
                {orders.length} {orders.length === 1 ? "preparación" : "preparaciones"} · {minutes} min
              </Text>
            </View>
            <View style={s.divider} />
            {visible.map((o, index) => {
              const status = workStatus(o, now);
              const product = products.get(o.quote) ?? data.olderPlans?.[o.quote]?.product;
              const localTime = (time: string) =>
                (time.slice(0, 10) === day ? "" : longDay(time.slice(0, 10), today) + " · ") + time.slice(11);
              return (
                <Tap
                  key={o.quote}
                  accessibilityRole="button"
                  accessibilityHint="Ver pedido"
                  onPress={() => open({ kind: "detail", order: o })}
                  style={styles.event}
                >
                  {!compact && <Text style={styles.time}>{o.starts.slice(11)}</Text>}
                  <View style={styles.axis}>
                    <View style={[styles.dot, status.urgent && styles.lateDot]} />
                    {index < orders.length - 1 && <View style={styles.path} />}
                  </View>
                  <View style={styles.content}>
                    {compact && <Text style={styles.time}>{o.starts.slice(11)}</Text>}
                    <Text
                      accessibilityLiveRegion="polite"
                      style={[styles.status, status.urgent && styles.late]}
                    >
                      {o === next ? "Siguiente" : status.label}
                    </Text>
                    <View style={s.row}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={s.label}>
                          {o.quantity} × {o.product}
                        </Text>
                        <Text style={s.text}>
                          {clients.get(o.customer) ?? "Cliente"}
                          {o.cart ? " · Venta conjunta" : ""}
                        </Text>
                      </View>
                      {!compact && <ItemIcon name={o.product} icon={product?.icon} size={39} />}
                    </View>
                    <Text style={s.small}>
                      Fin {localTime(o.finishes)} · Entrega {localTime(o.delivery)}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={brand.forest}
                    style={{ alignSelf: "center" }}
                  />
                </Tap>
              );
            })}
            {purchases[day] && <Shopping list={purchases[day]} />}
          </Card>
        );
      })}
      {lines.length > limit && (
        <GhostButton label={"Ver más · " + limit + " de " + lines.length} onPress={() => more(limit + 8)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  day: { gap: 8, paddingBottom: 10 },
  shopping: { ...s.row, minHeight: 48, borderTopWidth: 1, borderColor: brand.line, paddingTop: 6 },
  line: { ...s.row, flexWrap: "wrap", paddingVertical: 6 },
  event: { flexDirection: "row", gap: 9 },
  time: { fontFamily: display, fontSize: 17, color: brand.ink },
  axis: { alignItems: "center", paddingTop: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: brand.forest },
  lateDot: { backgroundColor: "#B4321F" },
  path: { flex: 1, width: 2, backgroundColor: brand.line },
  content: { flex: 1, gap: 5, paddingBottom: 8 },
  status: { color: brand.forest, fontSize: 14, fontWeight: "700", lineHeight: 20 },
  late: { color: "#A63821" },
});
