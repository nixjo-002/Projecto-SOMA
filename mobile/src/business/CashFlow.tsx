import { CashPayments, type PaymentProps } from "./CashPayments";
import { useMemo } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, control, radius, space } from "../brand";
import Tap from "../components/Tap";
import { Card, Hero, BigMoney, Eyebrow, s, Bar } from "../member/ui";
import { Segmented, GhostButton } from "../member/finance/kit";
import { Browse } from "./Browse";
import { Amount } from "./MoneyRows";
import { money } from "./model";
import type { Book } from "./cash";
import { cashFlow, periods, type Selection, type Period } from "./cashRange";
import { palette } from "./panelIdentity";

const options = (Object.keys(periods) as Period[]).map((value) => ({ value, label: periods[value] }));

export function CashFlow({
  data,
  openOrder,
  book,
  theme,
  selection,
  select,
}: PaymentProps & {
  book: Book;
  theme?: string;
  selection: Selection;
  select: (next: Selection) => void;
}) {
  const colors = palette(theme);
  const { period, anchor } = selection;
  const { range, totals, rows, deposits, payments } = useMemo(
    () => cashFlow(book, selection),
    [book, selection],
  );
  const current = range.end === book.today;
  const peak = Math.max(1, ...rows.map((row) => Math.max(row.incoming, row.outgoing)));
  const otherPayments = -totals.outgoing - (totals.movements.refund ?? 0);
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
      {(["collection", "refund"] as const).map((key) => {
        const total = totals.movements[key];
        return total ? (
          <CashPayments
            key={key + period + range.start}
            data={data}
            openOrder={openOrder}
            start={range.start}
            end={range.end}
            total={total}
            gross={totals.movements.collection ?? 0}
            showGross={!!totals.movements.refund}
          />
        ) : null;
      })}
      {[
        { label: "Aportes de capital", items: deposits, total: totals.movements.deposit ?? 0 },
        { label: "Pagos y retiros", items: payments, total: otherPayments },
      ].map(({ label, items, total }) =>
        total ? (
          <Card key={label + period + range.start}>
            <Amount strong label={label} value={total} />
            <Browse
              items={items}
              hint="Buscar por concepto o proveedor"
              label={(item) => item.label + " " + item.detail}
            >
              {(item) => (
                <View
                  key={item.id}
                  style={{ borderTopWidth: 1, borderTopColor: brand.paper, paddingTop: space.medium }}
                >
                  <Amount label={item.label} value={item.cents} />
                  <Text style={s.small}>
                    {item.day.split("-").reverse().join("/")} · {item.detail}
                  </Text>
                </View>
              )}
            </Browse>
            {items.reduce((sum, item) => sum + item.cents, 0) !== total && (
              <Text style={s.small}>
                Faltan movimientos por mostrar. Actualiza Caja para ver el detalle completo.
              </Text>
            )}
          </Card>
        ) : null,
      )}
      {period !== "day" && rows.length > 0 && (
        <Card>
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
        </Card>
      )}
    </>
  );
}
