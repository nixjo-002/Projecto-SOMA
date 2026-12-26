import { useMemo } from "react";
import { Text, View, StyleSheet, useWindowDimensions } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { SomaMascot } from "../components/SomaMascot";
import { Hero, Card, Eyebrow, s } from "../member/ui";
import { PrimaryButton } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { when } from "./orders";
import { overview, sections } from "./navigation";
import type { Task } from "./OrderSheet";

type Props = { data: Workshop; go: (key: string) => void };
export function Directory({ data, go, active }: Props & { active?: string }) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <>
      {sections(data).map((g) => (
        <View key={g.name} style={{ gap: 8 }}>
          <Eyebrow>{g.name}</Eyebrow>
          <View style={styles.grid}>
            {g.items.map(([key, label, icon]) => {
              const selected = active === key;
              return (
                <Tap
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => go(key)}
                  style={[
                    styles.tile,
                    { flexBasis: width / fontScale < 350 ? "100%" : "46%" },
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
export function BusinessHome({ data, go, open }: Props & { open: (task: Task) => void }) {
  const { count, next, due, setup } = useMemo(() => overview(data), [data]);
  const customer = next && data.customers.find((c) => c.id === next.customer);
  return (
    <>
      <Hero dots={false}>
        <View style={s.row}>
          <View style={{ flex: 1, gap: 6 }}>
            <Eyebrow light>{setup ? "Primeros pasos" : "Resumen del negocio"}</Eyebrow>
            <Text accessibilityRole="header" style={s.heroTitle}>
              {data.shop.name}
            </Text>
          </View>
          <SomaMascot pose={setup ? "notebook" : "calendar"} size={78} />
        </View>
        {!setup && (
          <Tap
            accessibilityRole="button"
            accessibilityLabel={count + " pedidos en curso, " + money(due) + " por cobrar. Ver pedidos"}
            onPress={() => go("order")}
            style={styles.metrics}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.figure}>{count}</Text>
              <Text style={s.heroText}>En curso</Text>
            </View>
            <View style={{ flex: 2 }}>
              <Text style={styles.figure}>{money(due)}</Text>
              <Text style={s.heroText}>Por cobrar</Text>
            </View>
            <Ionicons name="chevron-forward" size={21} color={brand.goldSoft} />
          </Tap>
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
      {setup ? (
        <PrimaryButton label={setup.title} onPress={() => go(setup.key)} />
      ) : next ? (
        <Tap
          accessibilityRole="button"
          onPress={() =>
            open(next.cart ? { kind: "sale", cart: next.cart } : { kind: "detail", order: next })
          }
        >
          <Card style={{ gap: 6 }}>
            <View style={s.row}>
              <Ionicons name="time-outline" color={brand.forest} size={20} />
              <Eyebrow>Próxima entrega</Eyebrow>
            </View>
            <View style={s.row}>
              <Text style={[s.title, { flex: 1 }]}>{customer?.name ?? next.product}</Text>
              <Ionicons name="chevron-forward" size={22} color={brand.forest} />
            </View>
            <Text style={s.text}>
              {when(next.delivery)} · {next.cart ? "Venta conjunta" : next.quantity + " × " + next.product}
            </Text>
          </Card>
        </Tap>
      ) : (
        <PrimaryButton label="Nuevo pedido" onPress={() => go("quote")} />
      )}
      <Directory data={data} go={go} />
    </>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderColor: brand.line,
    borderWidth: 1,
    borderRadius: 18,
    minHeight: 62,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  selected: { backgroundColor: brand.goldWash, borderColor: brand.gold },
  metrics: { ...s.row, borderTopWidth: 1, borderColor: "#ffffff33", paddingTop: 12 },
  figure: { ...s.heroTitle, fontSize: 23, color: brand.goldSoft },
});
