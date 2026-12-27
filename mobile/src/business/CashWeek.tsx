import { useMemo, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { brand, space, typography, radius, control } from "../brand";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { Card, s, Eyebrow, Dot } from "../member/ui";
import { Details } from "./Details";
import { money } from "./model";
import { Amount } from "./MoneyRows";
import { cashPeriod, cashSources, recentCashDays, type Book } from "./cash";
import { palette } from "./panelIdentity";

export function CashWeek({ book, theme }: { book: Book; theme?: string }) {
  const days = useMemo(() => recentCashDays(book), [book]);
  const colors = palette(theme);
  const [selected, pick] = useState(book.today);
  const current = useMemo(() => cashPeriod(book, selected), [book, selected]);
  const index = days.findIndex((d) => d.day === selected);
  const peak = Math.max(...days.map((d) => Math.max(d.incoming, d.outgoing)));
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  return (
    <Card style={{ gap: space.medium }}>
      <Eyebrow>Últimos 7 días</Eyebrow>
      {peak > 0 ? (
        <View style={{ flexDirection: "row" }}>
          {days.map(({ day, incoming, outgoing }) => {
            const active = selected === day;
            const date = day.split("-").reverse().join("/");
            return (
              <Tap
                key={day}
                accessibilityRole="button"
                accessibilityLabel={date + ", entradas " + money(incoming) + ", salidas " + money(outgoing)}
                accessibilityState={{ selected: active }}
                onPress={() => pick(day)}
                style={{
                  flex: 1,
                  minHeight: control.target,
                  paddingVertical: space.small,
                  gap: space.small,
                  backgroundColor: active ? colors.wash : brand.surface,
                  borderRadius: radius.field,
                }}
              >
                <View
                  style={{
                    height: 72,
                    flexDirection: "row",
                    alignItems: "flex-end",
                    justifyContent: "center",
                    gap: space.tight,
                  }}
                >
                  {[incoming, outgoing].map((amount, i) => (
                    <View
                      key={i}
                      style={{
                        width: "24%",
                        maxWidth: space.medium,
                        height: amount ? Math.max(2, (72 * amount) / peak) : 0,
                        backgroundColor: i ? brand.gold : colors.color,
                        borderTopLeftRadius: space.tight,
                        borderTopRightRadius: space.tight,
                      }}
                    />
                  ))}
                </View>
                <Text
                  style={[
                    typography.small,
                    {
                      textAlign: "center",
                      color: active ? colors.deep : brand.muted,
                      fontWeight: active ? "800" : "500",
                    },
                  ]}
                >
                  {!compact && day === book.today ? "Hoy" : day.slice(-2)}
                </Text>
              </Tap>
            );
          })}
        </View>
      ) : (
        <Text style={s.text}>Sin entradas ni salidas en los últimos siete días.</Text>
      )}
      <View accessibilityLiveRegion="polite" style={{ gap: space.small }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          {([-1, 0, 1] as const).map((step) => {
            if (!step)
              return (
                <Text key={step} style={[s.label, { flex: 1, textAlign: "center" }]}>
                  {selected === book.today ? "Hoy · " : ""}
                  {selected.split("-").reverse().join("/")}
                </Text>
              );
            const day = days[index + step];
            return peak > 0 ? (
              <Tap
                key={step}
                disabled={!day}
                accessibilityRole="button"
                accessibilityState={{ disabled: !day }}
                accessibilityLabel={step < 0 ? "Día anterior" : "Día siguiente"}
                onPress={() => pick(day.day)}
                style={{
                  alignItems: "center",
                  justifyContent: "center",
                  width: control.target,
                  height: control.target,
                  borderRadius: radius.field,
                  backgroundColor: day ? colors.wash : brand.paper,
                }}
              >
                <Ionicons
                  name={step < 0 ? "chevron-back" : "chevron-forward"}
                  size={18}
                  color={day ? colors.deep : brand.fieldLine}
                />
              </Tap>
            ) : null;
          })}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.medium }}>
          {(
            [
              ["Entradas", current.incoming, colors.color],
              ["Salidas", current.outgoing, brand.gold],
            ] as const
          ).map(([label, value, color]) => (
            <View key={label} style={{ flexGrow: 1, gap: space.tight }}>
              <View style={s.row}>
                <Dot color={color} />
                <Text style={s.small}>{label}</Text>
              </View>
              <Text style={typography.title}>{money(value)}</Text>
            </View>
          ))}
        </View>
        <Amount label="Cambio del día" value={current.change} />
      </View>
      <Details key={selected} label="Ver saldo y movimientos">
        <Amount label="Saldo inicial" value={current.opening} />
        {(Object.keys(current.movements) as (keyof typeof cashSources)[]).map((key) => (
          <Amount key={key} label={cashSources[key]} value={current.movements[key]!} />
        ))}
        <Amount label="Saldo final" value={current.closing} strong />
      </Details>
    </Card>
  );
}
