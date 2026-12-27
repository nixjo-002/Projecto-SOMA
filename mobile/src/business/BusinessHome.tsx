import { dailyBrief } from "./dailyBrief";
import { DailyActions } from "./DailyActions";
import { orderEntry } from "./guidance";
import { PurchaseRow } from "./PurchaseRow";
import { Details } from "./Details";
import { useMemo, useState, type ReactNode } from "react";
import { Text, View, StyleSheet, useWindowDimensions } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, space } from "../brand";
import Tap from "../components/Tap";
import { BusinessMark } from "./BusinessMark";
import { palette } from "./panelIdentity";
import { Hero, Eyebrow, s } from "../member/ui";
import { PrimaryButton } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { openOrder } from "./orders";
import { weekdayLong } from "../member/format";
import { DayAgenda } from "./DayAgenda";
import { dayPlan } from "./dayPlan";
import { useScheduleTime } from "./WorkshopTimeline";
import { overview, sections } from "./navigation";
import type { Edit } from "./Editor";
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
export function BusinessHome({
  costs,
  sell,
  personalize,
  data,
  go,
  open,
  startOrder,
  edit,
}: Props & {
  costs: ReactNode;
  sell: (product?: string) => void;
  personalize: () => void;
  edit: (action: Edit) => void;
  startOrder: () => void;
  open: (task: Task) => void;
}) {
  const colors = palette(data.identity?.theme);
  const name = data.identity?.name ?? data.shop.name;
  const [making, setMaking] = useState(false);
  const [route, showRoute] = useState(false);
  const [showExample, toggleExample] = useState(false);
  const { due, setup } = useMemo(() => overview(data), [data]);
  const choose = setup?.mode === "choose" && !making;
  const { width, fontScale } = useWindowDimensions();
  const lines = useMemo(() => data.orders.filter(openOrder), [data.orders]);
  const now = useScheduleTime(lines);
  const plan = useMemo(() => dayPlan(lines, now), [lines, now]);
  const { today } = plan;
  const brief = useMemo(() => dailyBrief(data, plan), [data, plan]);
  const canOrder = useMemo(() => orderEntry(data).kind === "order", [data]);
  const stacked = width / fontScale < 345 || brief.collectionLabel.length > 8;
  return (
    <>
      <View style={styles.summary}>
        <Hero
          dots={false}
          style={[{ backgroundColor: colors.color }, plan.first || setup ? styles.joined : undefined]}
        >
          <View style={s.row}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.date}>
                {choose
                  ? "Primeros pasos"
                  : setup
                    ? `Primera venta · Paso ${setup.step} de ${setup.total}`
                    : weekdayLong(today)}
              </Text>
              <Text accessibilityRole="header" style={s.heroTitle}>
                {name}
              </Text>
            </View>
            <Tap
              accessibilityRole="button"
              accessibilityLabel="Editar identidad del negocio"
              onPress={personalize}
            >
              <BusinessMark name={name} theme={colors.id} logo={data.identity?.logo} size={66} />
              <View
                style={{
                  position: "absolute",
                  bottom: -4,
                  right: -4,
                  borderRadius: 14,
                  backgroundColor: "white",
                  padding: 5,
                  borderColor: colors.color,
                  borderWidth: 2,
                }}
              >
                <Ionicons name="pencil" size={14} color={colors.color} />
              </View>
            </Tap>
          </View>
          {!setup && (
            <View style={[styles.metrics, stacked && styles.stacked]}>
              <Tap
                accessibilityRole="button"
                accessibilityHint="Ver entregas"
                onPress={() => go("order/today")}
                style={[styles.metric, stacked ? styles.inlineMetric : { flex: 1 }]}
              >
                <Text style={s.heroText}>Entregas hoy</Text>
                <View style={s.row}>
                  <Text style={styles.figure}>{brief.scheduled}</Text>
                  <Ionicons name="chevron-forward" size={17} color={brand.goldSoft} />
                </View>
              </Tap>
              <View style={stacked ? styles.horizontal : styles.vertical} />
              <Tap
                accessibilityRole="button"
                accessibilityHint="Ver saldos pendientes"
                onPress={() => go("order/collect")}
                style={[styles.metric, stacked ? styles.inlineMetric : { flex: 1.45 }]}
              >
                <Text style={s.heroText}>Cobros hasta hoy</Text>
                <View style={s.row}>
                  <Text style={styles.figure}>{brief.collectionLabel}</Text>
                  <Ionicons name="chevron-forward" size={17} color={brand.goldSoft} />
                </View>
              </Tap>
            </View>
          )}
          {!setup && brief.past > 0 && (
            <Text style={s.heroText}>
              {brief.past === 1
                ? "1 entrega pendiente de días anteriores"
                : brief.past + " entregas pendientes de días anteriores"}
            </Text>
          )}
          {!setup && due > brief.collect && (
            <Text style={s.heroText}>{money(due - brief.collect)} por cobrar después de hoy</Text>
          )}
          {setup && !choose && (
            <>
              <View style={s.row}>
                {Array.from({ length: setup.total }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      height: 5,
                      flex: 1,
                      borderRadius: 5,
                      backgroundColor: i < setup.step ? brand.goldSoft : colors.deep,
                    }}
                  />
                ))}
              </View>
            </>
          )}
        </Hero>
        {choose ? (
          <View style={styles.lesson}>
            <Text accessibilityRole="header" style={s.title}>
              ¿Qué quieres hacer primero?
            </Text>
            <PurchaseRow
              icon="pricetag-outline"
              title="Vender un producto"
              hint="Ya sabes el precio. Registra el artículo y cobra al entregarlo."
              onPress={() => edit({ kind: "product", direct: true })}
            />
            <View style={s.divider} />
            <PurchaseRow
              icon="calculator-outline"
              title="Calcular cuánto cobrar"
              hint="Si elaboras lo que vendes, suma materiales, tiempo y gastos."
              onPress={() => setMaking(true)}
            />
            <View style={s.divider} />
            <PurchaseRow
              icon="receipt-outline"
              title="Registrar una compra"
              hint="Anota lo que recibiste y cuánto pagaste o quedaste debiendo."
              onPress={() => go("purchases")}
            />
          </View>
        ) : setup?.mode === "direct" ? (
          <View style={styles.lesson}>
            <Text style={s.title}>{setup.title}</Text>
            <Text style={s.text}>{setup.help}</Text>
            <PrimaryButton label={setup.label} onPress={() => sell(setup.action.product)} />
            <PurchaseRow
              icon="add-circle-outline"
              title="Añadir otro producto"
              hint="Guarda otro artículo antes de vender."
              onPress={() => edit({ kind: "product", direct: true })}
            />
          </View>
        ) : (
          setup && (
            <View style={styles.lesson}>
              {setup.mode === "choose" && (
                <Tap accessibilityRole="button" style={styles.create} onPress={() => setMaking(false)}>
                  <Ionicons name="arrow-back" size={18} color={brand.forest} />
                  <Text style={styles.createText}>Otras formas de empezar</Text>
                </Tap>
              )}
              <Tap
                accessibilityRole="button"
                accessibilityState={{ expanded: route }}
                style={[styles.create, { minHeight: 44 }]}
                onPress={() => showRoute(!route)}
              >
                <Text style={[styles.createText, { flex: 1 }]}>
                  {route ? "Ocultar recorrido" : "Cómo llegar a tu primera venta"}
                </Text>
                <Ionicons name={route ? "chevron-up" : "chevron-down"} size={18} color={brand.forest} />
              </Tap>
              {route &&
                setup.milestones.map(({ done, label }, i) => (
                  <View key={label} style={s.row}>
                    <Ionicons
                      name={
                        done
                          ? "checkmark-circle"
                          : i + 1 === setup.step
                            ? "radio-button-on"
                            : "ellipse-outline"
                      }
                      size={18}
                      color={done || i + 1 === setup.step ? brand.forest : brand.muted}
                    />
                    <Text style={i + 1 === setup.step ? s.label : s.text}>
                      {i + 1}. {label}
                      {i + 1 === setup.step ? " · Ahora" : done ? " · Listo" : ""}
                    </Text>
                  </View>
                ))}
              <Text accessibilityRole="header" style={s.title}>
                {setup.title}
              </Text>
              <Text style={s.text}>{setup.help}</Text>
              <Tap
                accessibilityRole="button"
                accessibilityState={{ expanded: showExample }}
                style={styles.create}
                onPress={() => toggleExample(!showExample)}
              >
                <Ionicons name="bulb-outline" size={20} color={brand.forest} />
                <Text style={[styles.createText, { flex: 1 }]}>
                  {showExample ? "Ocultar ejemplo" : "Ver ejemplo con brownies"}
                </Text>
                <Ionicons name={showExample ? "chevron-up" : "chevron-down"} size={18} color={brand.forest} />
              </Tap>
              {showExample && <Text style={s.text}>{setup.example}</Text>}
              <PrimaryButton
                label={setup.label}
                onPress={() => {
                  const action = setup.action;
                  if (action.kind === "page") go(action.key);
                  else if (action.kind === "create") open(action);
                  else edit(action);
                }}
              />
              {setup.step === 1 && (
                <>
                  <PurchaseRow
                    icon="layers-outline"
                    title="Ya tengo ingredientes"
                    hint="Cuenta lo que te queda sin mover dinero."
                    onPress={() => go("stock/opening")}
                  />
                  <View style={s.divider} />
                  <PurchaseRow
                    icon="cart-outline"
                    title="Hice una compra"
                    hint="Registra lo recibido y el pago o la deuda."
                    onPress={() => go("purchases")}
                  />
                </>
              )}
              {setup.step === 1 && (
                <Tap
                  accessibilityRole="button"
                  style={styles.secondary}
                  onPress={() => edit({ kind: "recipe" })}
                >
                  <Text style={styles.createText}>Prefiero empezar por la receta</Text>
                </Tap>
              )}
              {data.activity !== "preparations" && setup.step === 2 && !data.products.length && (
                <PurchaseRow
                  icon="pricetag-outline"
                  title="Vender sin receta"
                  hint="Registra el artículo y su precio si ya está listo para vender."
                  onPress={() => edit({ kind: "product", direct: true })}
                />
              )}
              {setup.step === 2 && (
                <Tap
                  accessibilityRole="button"
                  style={styles.secondary}
                  onPress={() => edit({ kind: "offer" })}
                >
                  <Text style={styles.createText}>Añadir otro ingrediente</Text>
                </Tap>
              )}
            </View>
          )
        )}
        {plan.first && (
          <DayAgenda
            brief={brief}
            go={go}
            plan={plan}
            data={data}
            open={open}
            all={() => go("order")}
          />
        )}
      </View>
      {(!setup || data.products.length > 0 || brief.alerts.length > 0) && (
        <DailyActions
          color={colors.color}
          go={go}
          sell={() => sell()}
          order={startOrder}
          canSell={!!data.products.length && setup?.mode !== "direct"}
          canOrder={canOrder}
          work={lines.some((o) => o.status === "confirmed" || o.status === "preparing")}
          alerts={plan.first ? brief.alerts.filter((a) => a !== brief.shoppingAlert) : brief.alerts}
        />
      )}
      <View style={{ paddingHorizontal: space.page }}>
        <Details label="Ver todas las secciones">
          <Directory data={data} go={go} startOrder={startOrder} />
          {!data.recipes.length && !making && setup?.mode !== "make" && costs}
        </Details>
      </View>
      {(!!data.recipes.length || making || setup?.mode === "make") && costs}
    </>
  );
}
const styles = StyleSheet.create({
  lesson: { padding: 18, gap: 10 },
  secondary: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  summary: { backgroundColor: "white", borderRadius: 24, overflow: "hidden" },
  joined: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 16 },
  date: { fontSize: 14, fontWeight: "600", color: brand.goldSoft },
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
