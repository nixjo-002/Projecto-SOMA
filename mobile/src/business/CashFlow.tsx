import { useMemo } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, control, radius, space } from "../brand";
import Tap from "../components/Tap";
import { Card, Hero, BigMoney, Eyebrow, s, Bar } from "../member/ui";
import { Segmented, GhostButton } from "../member/finance/kit";
import { Details } from "./Details";
import { Amount } from "./MoneyRows";
import { money } from "./model";
import { cashSources, kinds, type Book } from "./cash";
import { cashFlow, periods, type Selection, type Period } from "./cashRange";
import { palette } from "./panelIdentity";

const options = (Object.keys(periods) as Period[]).map((value) => ({ value, label: periods[value] }));

export function CashFlow({
  book,
  theme,
  selection,
  select,
}: {
  book: Book;
  theme?: string;
  selection: Selection;
  select: (next: Selection) => void;
}) {
  const colors = palette(theme);
  const { period, anchor } = selection;
  const { range, totals, rows, entries } = useMemo(() => cashFlow(book, selection), [book, selection]);
  const current = range.end === book.today;
  const peak = Math.max(1, ...rows.map((row) => Math.max(row.incoming, row.outgoing)));
  const sources = Object.keys(totals.movements) as (keyof typeof cashSources)[];
  const byMonth = period === "year";
  function arrow(direction: "previous" | "next") {
    const target = range[direction];
    return (
      <Tap
        accessibilityRole="button"
        accessibilityLabel={periods[period] + (direction === "previous" ? " anterior" : " siguiente")}
        disabled={!target}
        accessibilityState={{ disabled: !target }}
        onPress={() => target && select({ period, anchor: target })}
        style={{
          width: control.target,
          height: control.target,
          borderRadius: radius.field,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.deep,
        }}
      >
        <Ionicons
          name={direction === "previous" ? "chevron-back" : "chevron-forward"}
          size={21}
          color={target ? brand.surface : "#ffffff66"}
        />
      </Tap>
    );
  }
  return (
    <>
      <Hero dots={false} style={{ backgroundColor: colors.color, gap: space.medium }}>
        <Segmented
          value={period}
          options={options}
          onChange={(next) => select({ period: next, anchor: current ? book.today : anchor })}
        />
        <View style={s.row}>
          {arrow("previous")}
          <View style={{ flex: 1, alignItems: "center" }} accessibilityLiveRegion="polite">
            <Text style={[s.label, { color: brand.surface, textAlign: "center" }]}>{range.label}</Text>
            {current && period !== "day" && <Text style={s.heroText}>Hasta hoy</Text>}
          </View>
          {arrow("next")}
        </View>
        <View>
          <Text style={[s.eyebrow, { color: brand.surface }]}>
            {current ? "Saldo en caja hoy" : "Saldo al final del período"}
          </Text>
          <BigMoney light value={totals.closing / 100} size={36} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.medium }}>
          {(
            [
              ["Entradas", totals.incoming, "arrow-down-circle-outline"],
              ["Salidas", totals.outgoing, "arrow-up-circle-outline"],
            ] as const
          ).map(([label, value, icon]) => (
            <View key={label} style={{ flexGrow: 1, gap: space.tight }}>
              <View style={s.row}>
                <Ionicons name={icon} size={18} color={brand.surface} />
                <Text style={s.heroText}>{label}</Text>
              </View>
              <Text style={[s.title, { color: brand.surface }]}>{money(value)}</Text>
            </View>
          ))}
        </View>
        <View
          style={{
            backgroundColor: colors.deep,
            padding: space.medium,
            borderRadius: radius.field,
            gap: space.tight,
          }}
        >
          <Amount light label="Saldo inicial" value={totals.opening} />
          <Amount light label="Cambio en caja" value={totals.change} />
        </View>
        {!rows.length && <Text style={s.heroText}>Sin entradas ni salidas en este período.</Text>}
      </Hero>
      {!current && (
        <GhostButton
          label={
            {
              day: "Volver a hoy",
              week: "Volver a esta semana",
              month: "Volver a este mes",
              year: "Volver a este año",
            }[period]
          }
          onPress={() => select({ period, anchor: book.today })}
        />
      )}
      {(period !== "day" ? rows.length > 0 : sources.length > 0) && (
        <Card>
          {period !== "day" && (
            <>
              <Eyebrow>{byMonth ? "Meses con movimientos" : "Días con movimientos"}</Eyebrow>
              <View style={s.row}>
                <Text style={[s.small, { flex: 1 }]}>Fecha</Text>
                <Text style={[s.small, { flex: 1, textAlign: "right" }]}>Entradas</Text>
                <Text style={[s.small, { flex: 1, textAlign: "right" }]}>Salidas</Text>
                <View style={{ width: 14 }} />
              </View>
              {rows.map((row) => (
                <Tap
                  key={row.anchor}
                  accessibilityRole="button"
                  accessibilityLabel={
                    row.label + ", entradas " + money(row.incoming) + ", salidas " + money(row.outgoing)
                  }
                  onPress={() => select({ period: byMonth ? "month" : "day", anchor: row.anchor })}
                  style={[s.row, { minHeight: control.target }]}
                >
                  <Text style={[s.label, { flex: 1 }]}>{row.label}</Text>
                  {[row.incoming, row.outgoing].map((value, i) => (
                    <View key={i} style={{ flex: 1, gap: space.tight }}>
                      <Text style={[s.label, { textAlign: "right" }]}>{money(value)}</Text>
                      <Bar
                        pct={(100 * value) / peak}
                        color={i ? brand.gold : colors.color}
                        height={5}
                        track={brand.paper}
                      />
                    </View>
                  ))}
                  <Ionicons name="chevron-forward" size={14} color={brand.muted} />
                </Tap>
              ))}
            </>
          )}
          {!!sources.length && (
            <Details
              key={period + range.start}
              label="Entradas y salidas por concepto"
              initiallyOpen={period === "day"}
            >
              {sources
                .sort((a, b) => totals.movements[b]! - totals.movements[a]!)
                .map((key) => (
                  <Amount
                    key={key}
                    label={cashSources[key]}
                    value={totals.movements[key]!}
                    color={totals.movements[key]! > 0 ? colors.color : brand.gold}
                  />
                ))}
            </Details>
          )}
        </Card>
      )}
      {!!entries.length && (
        <Card>
          <Details key={period + range.start} label="Registros y cuentas del período">
            {entries.map((e) => (
              <View key={e.sequence}>
                <Amount label={e.extraQuote ? "Adicional del pedido" : kinds[e.kind]} value={e.cents} />
                <Text style={s.small}>
                  {e.day.split("-").reverse().join("/")} · #{e.sequence} · {e.label}
                  {e.bill ? " · Cuenta #" + e.bill : ""}
                </Text>
              </View>
            ))}
          </Details>
        </Card>
      )}
    </>
  );
}
