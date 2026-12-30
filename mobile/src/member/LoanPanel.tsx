import { FineReceipt } from "./FineReceipt";
import { LoanFine } from "./LoanFine";
import { api } from "../api";
import { useSession } from "../sessionContext";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { money, periodName, shortDay } from "./format";
import { Card, Row, Hero, Bar, BigMoney, Eyebrow, s } from "./ui";
import { GhostButton, PrimaryButton, Sheet, Segmented } from "./finance/kit";
import { loanArrears, loanSchedule, repaymentOptions } from "./loanOptions";
import type { MemberGroupView, MemberLoan } from "./types";

function Line({ label, value }: { label: string; value: number }) {
  return (
    <Row>
      <Text style={[s.text, { flex: 1 }]}>{label}</Text>
      <Text style={st.figure}>{money(value)}</Text>
    </Row>
  );
}
export function LoanPanel({
  data,
  account,
  offline,
}: {
  data: MemberGroupView;
  account: string;
  offline: boolean;
}) {
  const [showInterest, setShowInterest] = useState(false);
  const [showBalance, setShowBalance] = useState(false);
  const { totals, late, immediate, dueToday, upcoming, next, balance } = loanSchedule(data.loans, data.today);
  const headline = late.count ? (dueToday ? "Para ponerte al día hoy" : "Total vencido")
    : dueToday ? "Vence hoy" : next ? `Próximo pago · ${shortDay(next.day)}`
    : balance ? "Saldo pendiente" : "Préstamos pagados";
  const mixed = data.loans.some(
    (l) => l.rate > 0 && !l.interestTotal && l.capitalTotal > l.original,
  );
  const loans = [...data.loans].sort(
    (a, b) => Number(b.remaining > 0) - Number(a.remaining > 0),
  );
  const pct = totals.projected ? (100 * totals.paid) / totals.projected : 0;
  return (
    <>
      <Hero>
        <Text style={st.tag}>
          {account} · {data.group.cycleYear}
        </Text>
        <Text style={s.heroText}>{headline}</Text>
        <BigMoney light value={immediate || next?.amount || balance} size={40} />
        {late.count > 0 && dueToday > 0 && (
          <Text style={s.heroText}>{money(late.due)} vencidos · {money(dueToday)} vencen hoy</Text>
        )}
        {late.count > 0 && (
          <LoanFine compact rows={loans.flatMap(l => l.installments)} today={data.today} account={account} offline={offline} />
        )}
        {late.growth > 0 && late.known && !offline && (
          <Text style={s.heroText}>Si sigue pendiente, mañana aumenta {money(late.growth)}.</Text>
        )}
        {offline && <Text style={s.heroText}>Datos guardados. Actualiza antes de pagar.</Text>}
        {immediate > 0 && next && (
          <>
            <View style={st.divider} />
            <Row>
              <Text style={[s.heroText, { flex: 1 }]}>Por vencer</Text>
              <Text style={st.light}>{money(upcoming)}</Text>
            </Row>
            <Text style={s.heroText}>Próximo pago · {shortDay(next.day)}{upcoming !== next.amount ? ` · ${money(next.amount)}` : ""}</Text>
          </>
        )}
        {balance > 0 && (
          <>
            <View style={st.divider} />
            <Tap accessibilityRole="button" accessibilityState={{ expanded: showBalance }}
              onPress={() => setShowBalance(value => !value)} style={[s.row, { minHeight: 46 }]}>
              <Text style={[s.heroText, { flex: 1, fontWeight: "700" }]}>{late.known ? "Deuda total" : "Saldo sin multas"}</Text>
              <Text style={st.light}>{money(balance)}</Text>
              <Ionicons name={showBalance ? "chevron-up" : "chevron-down"} size={20} color="white" />
            </Tap>
            {showBalance && (
              <View style={{ gap: 6 }}>
                {mixed ? <Text style={s.heroText}>Capital e interés · {money(totals.balance)}</Text> : (
                  <>
                    <Text style={s.heroText}>Capital pendiente · {money(totals.capital)}</Text>
                    <Text style={s.heroText}>Interés pendiente · {money(totals.future)}</Text>
                  </>
                )}
                {late.known && late.fine > 0 && <Text style={s.heroText}>Multas incluidas · {money(late.fine)}</Text>}
              </View>
            )}
          </>
        )}
      </Hero>
      {mixed ? (
        <Card>
          <Text style={s.text}>
            Hay cuotas antiguas sin desglose. Consulta con administración para
            conocer el interés total.
          </Text>
        </Card>
      ) : totals.projected > 0 ? (
        <Card>
          <Tap accessibilityRole="button" accessibilityState={{ expanded: showInterest }}
            onPress={() => setShowInterest(value => !value)} style={[s.row, { minHeight: 48 }]}>
            <Ionicons name="trending-up" size={22} color={brand.forest} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.label}>Intereses del ciclo</Text>
              <Text style={s.small}>{money(totals.paid)} pagados de {money(totals.projected)}</Text>
            </View>
            <Ionicons name={showInterest ? "chevron-up" : "chevron-down"} size={22} color={brand.forest} />
          </Tap>
          <Bar pct={pct} height={6} color={brand.forest} track={brand.goldSoft} />
          {showInterest && (
            <>
              <Line label="Intereses pagados" value={totals.paid} />
              <Line label="Incluidos en el saldo pendiente" value={totals.future} />
              <Text style={s.small}>
                Si cumples el calendario actual, tus préstamos aportarán {money(totals.projected)} en intereses al grupo.
                El reparto que te corresponde se calcula por separado.
              </Text>
            </>
          )}
        </Card>
      ) : null}
      {loans.map((loan, i) => (
        <LoanDetail
          key={loan.id}
          loan={loan}
          data={data}
          account={account}
          offline={offline}
          first={i === 0}
        />
      ))}
    </>
  );
}
function LoanDetail({
  loan: l,
  data,
  account,
  offline,
  first,
}: {
  loan: MemberLoan;
  data: MemberGroupView;
  account: string;
  offline: boolean;
  first: boolean;
}) {
  const [expanded, toggle] = useState(first && l.remaining > 0);
  const [mode, setMode] = useState<"pay" | "extend" | null>(null);
  const [choice, select] = useState(0);
  const [failed, fail] = useState(false);
  const count = l.installments.length;
  const late = loanArrears([l]);
  const next =
    l.installments.find((i) => i.status === "overdue") ??
    l.installments.find((i) => i.status !== "paid");
  const plan = repaymentOptions(
    l,
    data.loans,
    data.today,
    data.group.cycleYear,
  );
  const extension = plan?.extensions[choice] ?? plan?.extensions[0];
  const done = l.remaining <= 0;
  const change = mode === "extend" && !!extension;
  const title = change ? "Ampliar el plazo" : "Liquidar hoy";
  const active = !done && !data.closeout;
  const legacy = l.rate > 0 && !l.interestTotal && l.capitalTotal > l.original;
  const { session } = useSession();
  const path = "member/loan-changes/" + l.id;
  type State = { status: string; months: number; total: number };
  const [state, update] = useState<State>();
  const [busy, sending] = useState(false);
  const waiting = state?.status === "pending" || state?.status === "approved";
  useEffect(() => {
    if (!session || offline || data.closeout || !expanded) return;
    let live = true;
    api<State>(path, session)
      .then((v) => {
        if (live) update(v);
      })
      .catch(() => {
        if (live) update(undefined);
      });
    return () => {
      live = false;
    };
  }, [session, offline, path, data.closeout, expanded]);
  const request = async () => {
    if (!plan || busy || waiting || offline || !session) return;
    sending(true);
    fail(false);
    try {
      update(
        await api<State>(path, session, {
          months: change && extension ? extension.months : 0,
          total: Math.round(
            (change && extension ? extension.total : plan.payoff) * 100,
          ),
          interest: Math.round(
            (change && extension ? extension.interest : plan.retained) * 100,
          ),
          waived: change ? 0 : Math.round(plan.waived * 100),
        }),
      );
      setMode(null);
    } catch {
      fail(true);
    } finally {
      sending(false);
    }
  };
  return (
    <Card>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => toggle(!expanded)}
        style={s.row}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Eyebrow>
            {done ? "Finalizado" : late.count ? "En mora" : "Activo"} · {count} {count === 1 ? "cuota" : "cuotas"}
          </Eyebrow>
          <Text style={s.title}>Préstamo de {money(l.original)}</Text>
          <Text style={s.small}>
            {l.rate}% mensual · {l.progress}% del capital devuelto
          </Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          color={brand.forest}
          size={22}
        />
      </Tap>
      <Bar pct={l.progress} />
      {next && (
        <View
          style={[
            st.band,
            l.overdueInstallments > 0 && { backgroundColor: "#FBE9E5" },
          ]}
        >
          <Text style={s.label}>
            {l.overdueInstallments ? "Venció" : "Próxima cuota"} ·{" "}
            {shortDay(next.dueDay)}
          </Text>
          <Text style={st.figure}>{money(next.pending)}</Text>
        </View>
      )}
      {expanded && (
        <>
          <Line label="Capital devuelto" value={l.capitalPaid} />
          <Line label="Capital pendiente" value={l.capitalLeft} />
          <Line label="Interés pagado" value={l.interestPaid} />
          <Line label="Interés pendiente" value={l.interestLeft} />
          {legacy && (
            <Text style={s.fine}>
              Este préstamo antiguo combina capital e interés. Solicita el
              desglose al administrador.
            </Text>
          )}
          {state && state.status !== "none" && (
            <View
              style={{
                backgroundColor: brand.goldWash,
                padding: 15,
                borderRadius: 16,
                gap: 6,
              }}
            >
              <Text style={s.label}>
                {state.months
                  ? "Ampliación a " + state.months + " cuotas"
                  : "Liquidación"}{" "}
                · {money(state.total / 100)}
              </Text>
              <Text style={s.text}>
                {
                  {
                    pending: "En revisión por el administrador",
                    approved: "Aprobada · Falta registrar el cobro",
                    extended: "Plazo actualizado",
                    settled: "Liquidación registrada",
                    rejected: "Solicitud rechazada",
                    reversed: "Cobro anulado",
                  }[state.status]
                }
              </Text>
            </View>
          )}
          {active &&
            !waiting &&
            (!plan || legacy ? (
              <Text style={s.small}>
                {late.count
                  ? "Ponte al día con las cuotas vencidas para simular un cambio de plazo o una liquidación."
                  : "Solicita una revisión del saldo antes de cambiar el plazo o liquidar."}
              </Text>
            ) : (
              <>
                <Tap
                  accessibilityRole="button"
                  onPress={() => setMode("pay")}
                  style={{
                    minHeight: 52,
                    borderRadius: 16,
                    justifyContent: "center",
                    backgroundColor: brand.forest,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontWeight: "700",
                      fontSize: 17,
                      textAlign: "center",
                      color: "white",
                    }}
                  >
                    Simular pago anticipado
                  </Text>
                </Tap>
                {plan.extensions.length ? (
                  <GhostButton
                    label="Comparar plazos"
                    onPress={() => {
                      select(0);
                      setMode("extend");
                    }}
                  />
                ) : (
                  <Text style={s.small}>
                    Sin ampliaciones disponibles dentro de este ciclo y
                    calendario.
                  </Text>
                )}
              </>
            ))}
          <Text style={s.label}>Calendario de pagos</Text>
          {l.installments.map((row) => (
            <View key={row.period} style={st.entry}>
              <Row>
                <Ionicons
                  name={
                    row.status === "paid" ? "checkmark-circle" : "time-outline"
                  }
                  color={row.status === "overdue" ? "#B42318" : brand.forest}
                  size={20}
                />
                <Text style={[s.label, { flex: 1 }]}>
                  {shortDay(row.dueDay)} ·{" "}
                  {(
                    {
                      paid: "Pagada",
                      partial: "Parcial",
                      overdue: "Vencida",
                    } as Record<string, string>
                  )[row.status] ?? "Pendiente"}
                </Text>
                <Text style={st.figure}>
                  {money(row.status === "paid" ? row.total : row.pending)}
                </Text>
              </Row>
              <Text style={s.small}>
                Capital {money(row.capital)} · Interés {money(row.interest)}
              </Text>
              {row.status !== "paid" && !!row.applied && (
                <Text style={s.label}>Abonado {money(row.applied)} de {money(row.total)}</Text>
              )}
              {!!row.finePaid && <FineReceipt fine={row.finePaid} base={row.applied} />}
              {row.status === "overdue" && (row.fine ?? 0) > 0 ? (
                <LoanFine
                  compact
                  rows={[row]}
                  today={data.today}
                  account={account}
                  offline={offline}
                />
              ) : (
                !row.applied && row.pending > 0 &&
                row.pending !== row.total && (
                  <Text style={s.fine}>
                    Cuota original {money(row.total)}
                  </Text>
                )
              )}
            </View>
          ))}
        </>
      )}
      {mode && plan && active && (
        <Sheet
          visible
          title={title}
          subtitle={account + " · Simulación"}
          onClose={() => {
            setMode(null);
            fail(false);
          }}
        >
          {plan.extensions.length > 0 && (
            <Segmented
              value={mode}
              options={[
                { value: "pay", label: "Liquidar" },
                { value: "extend", label: "Ampliar" },
              ]}
              onChange={setMode}
            />
          )}
          {change && extension && (
            <>
              <Text style={s.label}>Cuotas restantes</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {plan.extensions.map((p, i) => (
                  <Tap
                    accessibilityRole="button"
                    accessibilityLabel={p.months + " cuotas"}
                    accessibilityState={{ selected: i === choice }}
                    key={p.months}
                    onPress={() => select(i)}
                    style={[
                      st.chip,
                      i === choice && { backgroundColor: brand.forest },
                    ]}
                  >
                    <Text style={[s.label, i === choice && { color: "white" }]}>
                      {p.months}
                    </Text>
                  </Tap>
                ))}
              </View>
              <Text style={s.text}>
                Hasta {periodName(extension.rows[extension.months - 1].period)}{" "}
                · Interés mensual sobre el monto original.
              </Text>
            </>
          )}
          <View style={st.highlight}>
            <Text style={s.label}>
              {change ? "Interés adicional" : "Posible ahorro en intereses"}
            </Text>
            <BigMoney
              size={34}
              value={change ? (extension?.extra ?? 0) : plan.waived}
            />
            <Text style={s.text}>
              {change && extension && next
                ? "La próxima cuota pasa de " +
                  money(next.pending) +
                  " a " +
                  money(
                    extension.rows[0].capital + extension.rows[0].interest,
                  ) +
                  "."
                : "Se conservan intereses hasta el mes actual. Solo se descuentan meses futuros si el grupo lo aprueba."}
            </Text>
          </View>
          <Line label="Saldo actual" value={l.remaining} />
          <Line label="Capital pendiente" value={l.capitalLeft} />
          <Line
            label="Interés por pagar"
            value={change ? (extension?.interest ?? 0) : plan.retained}
          />
          <Line
            label={change ? "Nuevo total" : "Total para liquidar"}
            value={change ? (extension?.total ?? 0) : plan.payoff}
          />
          {change &&
            extension?.rows.map((r) => (
              <Line
                key={r.period}
                label={periodName(r.period)}
                value={r.capital + r.interest}
              />
            ))}
          <Text style={s.small}>
            Sin multas. Puede cambiar el reparto anual de intereses. La
            ampliación se aplica al aprobarla el administrador. El descuento
            requiere aprobación y cobro confirmado.
          </Text>
          {offline ? (
            <Text style={s.fine}>
              Actualiza los saldos en línea para solicitar una revisión.
            </Text>
          ) : (
            <PrimaryButton
              busy={busy}
              label="Enviar solicitud al administrador"
              onPress={request}
            />
          )}
          {failed && (
            <Text style={s.fine}>
              No se confirmó la solicitud. Actualiza el saldo y revisa su
              estado.
            </Text>
          )}
        </Sheet>
      )}
    </Card>
  );
}
const st = StyleSheet.create({
  figure: {
    fontWeight: "800",
    color: brand.forestDeep,
    fontSize: 18,
    fontVariant: ["tabular-nums"],
  },
  tag: {
    fontWeight: "800",
    color: brand.goldSoft,
    letterSpacing: 1,
    fontSize: 14,
  },
  divider: { height: 1, backgroundColor: "#FFFFFF40", marginVertical: 8 },
  light: { fontFamily: display, color: "white", fontSize: 20 },
  band: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 6,
    padding: 12,
    borderRadius: 15,
    backgroundColor: "#E8F2E9",
  },
  entry: { borderTopWidth: 1, borderColor: brand.line, gap: 4, paddingTop: 12 },
  highlight: {
    backgroundColor: brand.goldWash,
    borderRadius: 20,
    padding: 16,
    gap: 6,
  },
  chip: {
    minWidth: 46,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: brand.paper,
  },
});
