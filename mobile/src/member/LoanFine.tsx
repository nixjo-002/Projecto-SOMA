import { FineReceipt } from "./FineReceipt";
import { loanArrears } from "./loanOptions";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { money, shortDay, plural, periodName } from "./format";
import { Card, Row, s } from "./ui";
import { Sheet } from "./finance/kit";
import type { MemberLoan, ChargeLine } from "./types";

type Installment = MemberLoan["installments"][number];

export function LoanFine({
  rows,
  today,
  offline,
  compact,
  account,
}: {
  rows: Installment[];
  today: string;
  offline?: boolean;
  compact?: boolean;
  account?: string;
}) {
  const [open, show] = useState(false);
  const overdue = rows.filter((r) => r.status === "overdue");
  if (!overdue.length) return null;
  const { fine, due, base, growth, days, known } = loanArrears([
    { installments: overdue },
  ]);
  if (known && fine <= 0) return null;
  const heading = plural(overdue.length, "cuota vencida", "cuotas vencidas");
  const amount = known ? money(fine) : "Consultar";
  return (
    <>
      <Tap accessibilityRole="button" onPress={() => show(true)}>
        {compact ? (
          <Row style={a.link}>
            <Ionicons name="calculator-outline" color={rust} size={19} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={a.emphasis}>Multa incluida</Text>
              <Text style={a.emphasis}>{amount}</Text>
            </View>
            <Text style={a.emphasis}>Ver cálculo</Text>
            <Ionicons name="chevron-forward" color={rust} size={16} />
          </Row>
        ) : (
          <Card style={{ gap: 14, padding: 16 }}>
            <Row>
              <View style={a.icon}>
                <Ionicons name="time-outline" color={rust} size={24} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={a.title}>{heading}</Text>
                <Text style={s.small}>Al {shortDay(today)}</Text>
              </View>
              {days > 0 && (
                <Text style={a.pill}>
                  {overdue.length > 1 ? "Hasta " : ""}
                  {plural(days, "día", "días")}
                </Text>
              )}
            </Row>
            <Row style={{ alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={s.small}>Total vencido</Text>
                <Text style={a.money}>{money(due)}</Text>
              </View>
              {known && (
                <View style={a.column}>
                  <Text style={s.small}>Sin multa</Text>
                  <Text style={a.title}>{money(base)}</Text>
                </View>
              )}
            </Row>
            <Row style={a.link}>
              <Ionicons name="calculator-outline" color={rust} size={22} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={a.emphasis}>Multa incluida</Text>
                <Text style={{ color: rust, fontSize: 13 }}>Ver cálculo</Text>
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  a.title,
                  { color: rust, minWidth: 80, textAlign: "right" },
                ]}
              >
                {amount}
              </Text>
              <Ionicons name="chevron-forward" color={rust} size={18} />
            </Row>
            {offline ? (
              <Text style={s.small}>
                Datos guardados. Actualiza antes de pagar.
              </Text>
            ) : (
              growth > 0 && (
                <Text style={s.small}>
                  Si sigue pendiente, mañana aumenta {money(growth)}.
                </Text>
              )
            )}
          </Card>
        )}
      </Tap>
      {open && (
        <FineSheet
          overdue={overdue}
          today={today}
          offline={offline}
          account={account}
          growth={growth}
          fine={fine}
          onClose={() => show(false)}
        />
      )}
    </>
  );
}

type FineRow = Pick<
  Installment,
  "dueDay" | "daysOverdue" | "breakdown" | "fine" | "pending"
>;
function FineSheet({
  overdue,
  today,
  offline,
  account,
  growth,
  fine,
  onClose,
  loan = true,
  single = false,
}: {
  overdue: FineRow[];
  today: string;
  offline?: boolean;
  account?: string;
  growth: number;
  fine: number;
  onClose: () => void;
  loan?: boolean;
  single?: boolean;
}) {
  return (
    <Sheet
      visible
      title="Cálculo de la multa"
      subtitle={[account, "Al " + shortDay(today)].filter(Boolean).join(" · ")}
      onClose={onClose}
    >
      {overdue.map((r, i) => (
        <Card key={i} style={{ gap: 14 }}>
          <Row>
            <Text style={[a.title, { flex: 1 }]}>
              Venció el {shortDay(r.dueDay)}
            </Text>
            <Text style={a.pill}>
              {r.daysOverdue ? plural(r.daysOverdue, "día", "días") : "Vencida"}
            </Text>
          </Row>
          {r.breakdown?.length ? (
            <>
              <Text style={s.text}>
                {r.breakdown.some((step) => step.formula.includes("%"))
                  ? loan
                    ? "El porcentaje se aplica al interés pendiente de la cuota."
                    : "El porcentaje se aplica al saldo pendiente del cargo."
                  : "El grupo aplica un valor fijo por atraso."}
              </Text>
              {r.breakdown.map((step, j) => (
                <Row key={j}>
                  <View style={a.number}>
                    <Text style={a.emphasis}>{j + 1}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.label}>{step.label}</Text>
                    <Text style={s.small}>{step.formula}</Text>
                  </View>
                  <Text style={a.title}>{money(step.amount)}</Text>
                </Row>
              ))}
            </>
          ) : (
            <Text style={s.text}>
              {r.fine === 0
                ? "Esta cuota no tiene multa acumulada."
                : "Actualiza los datos para consultar la fórmula."}
            </Text>
          )}
          {r.fine != null && (
            <>
              <Row style={a.link}>
                <Text style={[a.emphasis, { flex: 1 }]}>Multa acumulada</Text>
                <Text style={[a.title, { color: rust }]}>{money(r.fine)}</Text>
              </Row>
              <Row>
                <Text style={[s.text, { flex: 1 }]}>Saldo sin multa</Text>
                <Text style={s.label}>{money(r.pending - r.fine)}</Text>
              </Row>
            </>
          )}
          <Row
            style={{
              borderTopWidth: 1,
              borderColor: brand.line,
              paddingTop: 12,
            }}
          >
            <Text style={[a.title, { flex: 1 }]}>
              {single ? "Total del cargo" : "Total vencido"}
            </Text>
            <Text style={a.title}>{money(r.pending)}</Text>
          </Row>
        </Card>
      ))}
      {offline ? (
        <Text style={s.small}>Datos guardados. Actualiza antes de pagar.</Text>
      ) : (
        growth > 0 && (
          <Text style={s.text}>
            Si sigue pendiente, la multa pasará de {money(fine)} a{" "}
            {money(fine + growth)} mañana.
          </Text>
        )
      )}
    </Sheet>
  );
}

export function FineLinks({
  lines,
  today,
  offline,
  compact = false,
}: {
  lines: ChargeLine[];
  today: string;
  offline?: boolean;
  compact?: boolean;
}) {
  const [selected, select] = useState<string>();
  const current = lines.find((l) => l.id === selected);
  const title = (l: ChargeLine) =>
    l.concept === "interest"
      ? "Interés de préstamo"
      : l.concept === "loan"
        ? "Préstamo"
        : l.label;
  return (
    <>
      {lines.map((line) => {
        if (line.concept === "fine")
          return (
            <View key={line.id}>
              {!compact && <Text style={s.small}>{periodName(line.period)}</Text>}
              <FineReceipt fine={line.pendingBase} pending />
            </View>
          );
        if (line.fine <= 0) return null;
        return (
          <Tap
            key={line.id}
            accessibilityRole="button"
            onPress={() => select(line.id)}
            style={[a.link, s.row]}
          >
            <Ionicons name="calculator-outline" color={rust} size={20} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={a.emphasis}>
                {compact ? "Multa incluida" : title(line)}
              </Text>
              <Text style={s.small}>
                {compact
                  ? "Ver cálculo"
                  : periodName(line.period) + " · Ver cálculo"}
              </Text>
            </View>
            <Text style={a.emphasis}>{money(line.fine)}</Text>
            <Ionicons name="chevron-forward" color={rust} size={16} />
          </Tap>
        );
      })}
      {current && (
        <FineSheet
          key={current.id}
          overdue={[{ ...current, pending: current.amount }]}
          today={today}
          offline={offline}
          account={title(current)}
          fine={current.fine}
          growth={current.growth ?? 0}
          loan={["interest", "loan"].includes(current.concept)}
          single
          onClose={() => select(undefined)}
        />
      )}
    </>
  );
}

export function FineSummary({
  lines,
  total,
  fines,
  today,
  offline,
}: {
  lines: ChargeLine[];
  total: number;
  fines: number;
  today: string;
  offline?: boolean;
}) {
  if (!fines) return null;
  return (
    <View style={{ gap: 9 }}>
      <Row>
        <Text style={[s.text, { flex: 1 }]}>Saldo sin multas</Text>
        <Text style={s.label}>{money(total - fines)}</Text>
      </Row>
      <Row>
        <Text style={[s.label, { flex: 1 }]}>Multas incluidas</Text>
        <Text style={a.emphasis}>{money(fines)}</Text>
      </Row>
      <FineLinks lines={lines} today={today} offline={offline} />
    </View>
  );
}
const rust = "#9A391F",
  blush = "#FFF0E8";
const a = StyleSheet.create({
  icon: { backgroundColor: blush, borderRadius: 14, padding: 9 },
  number: {
    backgroundColor: blush,
    borderRadius: 16,
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: display, fontSize: 18, color: brand.ink },
  emphasis: { fontSize: 15, fontWeight: "700", color: rust },
  pill: {
    backgroundColor: blush,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontWeight: "700",
    color: rust,
    fontSize: 13,
  },
  column: {
    flex: 0.8,
    borderLeftWidth: 1,
    borderColor: brand.line,
    paddingLeft: 18,
    gap: 4,
  },
  money: { fontFamily: display, fontSize: 31, color: brand.forestDeep },
  link: {
    backgroundColor: blush,
    borderRadius: 16,
    padding: 13,
    minHeight: 48,
  },
});
