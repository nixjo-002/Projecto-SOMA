import { financeRetention } from "./finance/retention";
import { agendaItems } from "./finance/agenda";
import { reservedAmount } from "./finance/amountLabels";
import React, { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import { longDay, money, monthLong, monthShort, plural } from "./format";
import type { Dialog } from "./finance/forms";
import type { AccountView, CashView, FlowBreakdown, FlowFields, Goal, MyFinance, PersonalLoan, StatementRow } from "./finance/types";
import { Bar, Card, Empty, Row, s as ui } from "./ui";
import { BalanceHero, InterestTab, SomaFundTab, Summary } from "./finance/Overview";
import { InterestMovement, MovementLine, ManualEntry, ManualActions } from "./finance/Movement";
import type { QueuedMovement } from "../offline/queue";
import SomaDialog from "../components/SomaDialog";
import { Chips, GhostButton, PrimaryButton, Sheet } from "./finance/kit";
import Tap from "../components/Tap";

// «Mis finanzas» del socio en la app: ver Y gestionar (como /dashboard/personal en la web).
// Cuatro pestañas, una pregunta cada una: ¿qué pasó este mes?, ¿qué viene?, ¿para qué ahorro?,
// ¿quién me debe? El dinero llega calculado del servidor; aquí solo se dibuja.
// Colores por concepto, como la web personal: ingresos verde, gastos rojo, por pagar ámbar,
// por cobrar violeta, metas dorado.
export const COLOR = { income: "#2E7D4F", expense: "#C2412D", payable: "#B7791F", receivable: "#7C5CBF" };

export type FinanceTab = "summary" | "movements" | "plans" | "goals" | "agenda" | "loans" | "interest" | "somaFund";

const dateOnly = (value: string) => value.slice(0, 10);
const monthTitle = (month: string) => `${monthLong(Number(month.slice(5, 7)) - 1)} ${month.slice(0, 4)}`;

type Props = {
  data: MyFinance;
  today: string;
  tab: FinanceTab;
  agendaKind?: "expense" | "income";
  onTab: (tab: FinanceTab, filter?: MoveFilter) => void;
  account: "bank" | "cash";
  onAccount: (account: "bank" | "cash") => void;
  moves: MoveFilter;
  onMoves: (filter: MoveFilter) => void;
  onMonth: (delta: number) => void;
  open: (dialog: Dialog) => void;
  /** Gastos e ingresos anotados sin internet que esperan ser enviados (docs/app-sin-internet.md). */
  onSync?: () => Promise<void>;
  pending?: QueuedMovement[];
  onRemovePending?: (id: string) => void;
};

// La vista se crea en su primera visita. Se retira al cambiar la lectura,
// incluso con el mismo mes, para no retener datos de otra cuenta o versión.
function FinancePane({ active, retain, data, children }: {
  active: boolean; retain: boolean; data: MyFinance; children: React.ReactNode;
}) {
  const [seen, remember] = useState(active && retain ? data : null);
  const keep = retain && (active || seen === data);
  if (seen !== (keep ? data : null)) remember(keep ? data : null);
  if (!active && !keep) return null;
  return (
    <View collapsable={false} style={active ? st.page : st.hiddenPage}
      pointerEvents={active ? "auto" : "none"} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {children}
    </View>
  );
}

export default function MemberFinance({ data, today, tab, agendaKind, onTab, account, onAccount, moves, onMoves, onMonth, open, pending = [], onSync, onRemovePending }: Props) {

  const current = tab === "goals" || tab === "agenda" ? "plans" : tab;
  const manual = React.useMemo(() => new Map(data.transactions.filter(t => t.can_void).map(t => [t.id, t])), [data.transactions]);
  const actions = React.useMemo(() => ({ manual, open }), [manual, open]);
  const retain = React.useMemo(() => financeRetention(data), [data]);
  const summary = React.useMemo(() => (
    <>
      <BalanceHero
        data={data}
        open={open}
        onSomaFund={() => onTab("somaFund")}
        actions={
          <Row style={{ gap: 10, marginTop: 4 }}>
            <HeroButton icon="remove" label="Gasto" onPress={() => open({ type: "movement", kind: "expense" })} />
            <HeroButton icon="add" label="Ingreso" onPress={() => open({ type: "movement", kind: "income" })} gold />
          </Row>
        }
      />
      <Summary
        data={data}
        today={today}
        open={open}
        onTab={onTab}
        onFlow={
          data.flows_view
            ? (kind, category) => {
                onTab("movements", { filter: kind, category: category ?? null });
              }
            : undefined
        }
      />
    </>
  ), [data, today, open, onTab]);
  const movements = React.useMemo(() => (
    <>
      <PrimaryButton label="Registrar movimiento" onPress={() => open({ type: "movement", kind: "expense", account })} />
      <Movements account={account} onAccount={onAccount} data={data} today={today} onMonth={onMonth} moves={moves} onMoves={onMoves} />
    </>
  ), [account, onAccount, data, today, onMonth, moves, onMoves, open]);
  const goals = tab === "goals";
  const planner = React.useMemo(() => (
    <Planner initialKind={agendaKind} goals={goals} data={data} today={today} open={open} />
  ), [agendaKind, goals, data, today, open]);
  return (
    <ManualActions.Provider value={actions}>
      <PendingCard onSync={onSync} items={pending} today={today} onRemove={onRemovePending} />
      <FinancePane active={current === "summary"} retain={retain.summary} data={data}>{summary}</FinancePane>
      <FinancePane active={current === "movements"} retain={retain.movements} data={data}>{movements}</FinancePane>
      <FinancePane key={goals ? "goals" : tab === "agenda" ? "agenda-" + agendaKind : "plans"} active={current === "plans"} retain={retain.plans} data={data}>{planner}</FinancePane>
      {current === "loans" ? <Loans data={data} today={today} open={open} /> : null}
      {current === "interest" ? <InterestTab data={data} today={today} /> : null}
      {current === "somaFund" && data.profile.can_view_soma_fund ? <SomaFundTab view={data.soma_fund_view} today={today} /> : null}
    </ManualActions.Provider>
  );
}

function HeroButton({ icon, label, onPress, gold }: { icon: "add" | "remove"; label: string; onPress: () => void; gold?: boolean }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`Registrar ${label.toLowerCase()}`} onPress={onPress} style={[st.heroButton, gold && { backgroundColor: brand.gold }]}>
      <Ionicons name={icon} size={20} color={gold ? brand.forestDeep : "#FFFFFF"} />
      <Text style={[st.heroButtonText, gold && { color: brand.forestDeep }]}>{label}</Text>
    </Tap>
  );
}

// ------------------------------------------------------------------ por enviar
// Lo anotado sin internet: se lista tal cual, sin sumarlo a ningún saldo (el saldo lo da el
// servidor cuando llega). Si el servidor rechazó uno, se ve el motivo y se puede quitar.
function PendingCard({ items, today, onRemove, onSync }: { onSync?: () => Promise<void>; items: QueuedMovement[]; today: string; onRemove?: (id: string) => void }) {
  const [discard, setDiscard] = useState<QueuedMovement | null>(null);
  const [sending, setSending] = useState(false);
  if (!items.length) return null;
  const failed = items.some((item) => item.error);
  return (
    <Card style={[{ gap: 10 }, st.pending]}>
      <Row style={{ gap: 10, alignItems: "center" }}>
        <View style={st.pendingIcon}>
          <Ionicons name={failed ? "alert-circle-outline" : "cloud-upload-outline"} size={20} color="#7A5B14" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[ui.label, { fontWeight: "800" }]}>Por enviar ({items.length})</Text>
          <Text style={ui.small}>Los pendientes se envían al recuperar la conexión. Los rechazados requieren revisión.</Text>
        </View>
      </Row>
      {onSync && items.some(item => !item.error) && (
        <GhostButton label={sending ? "Enviando…" : "Enviar ahora"} disabled={sending}
          onPress={() => { setSending(true); void onSync().finally(() => setSending(false)); }} />
      )}
      <SomaDialog onClose={() => setDiscard(null)} spec={discard ? {
        title: "¿Descartar anotación rechazada?",
        message: `${discard.body.description} · ${money(discard.body.amount)}. Se quitará del celular sin modificar el saldo.`,
        tone: "danger", icon: "trash-outline",
        actions: [
          { label: "Descartar", tone: "danger", onPress: () => onRemove?.(discard.id) },
          { label: "Cancelar", tone: "cancel" },
        ],
      } : null} />
      {items.map((item) => {
        const income = item.body.kind === "income";
        return (
          <View key={item.id} style={st.pendingRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={ui.label} numberOfLines={2}>{item.body.description}</Text>
              <Text style={ui.small}>{longDay(item.body.occurredOn, today)}</Text>
              {item.error ? <Text style={st.pendingError}>No se pudo guardar: {item.error}</Text> : null}
            </View>
            <Text style={[st.pendingAmount, { color: income ? COLOR.income : COLOR.expense }]}>
              {income ? "+" : "−"}
              {money(item.body.amount)}
            </Text>
            {item.error && onRemove ? (
              <Tap accessibilityRole="button" accessibilityLabel={`Quitar ${item.body.description}`} onPress={() => setDiscard(item)} style={st.pendingRemove}>
                <Ionicons name="trash-outline" size={20} color="#B42318" />
              </Tap>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

// ------------------------------------------------------------------ movimientos
// Filtros de Movimientos, como la web: Gastos e Ingresos muestran uno por uno con su total (y sus
// categorías); el total y las categorías llegan calculados en `flows_view`, aquí solo se compara.
type MoveKind = "all" | "income" | "expense" | "groups";
export type MoveFilter = { filter: MoveKind; category: string | null };
export const ALL_MOVES: MoveFilter = { filter: "all", category: null };

function passes(row: FlowFields, moves: MoveFilter) {
  if (moves.filter === "all") return true;
  if (moves.filter === "groups") return false;
  return row.flow === moves.filter && (!moves.category || row.categoryKey === moves.category);
}

function MoveChips({ moves, onMoves, groups, flows }: { moves: MoveFilter; onMoves: (moves: MoveFilter) => void; groups: boolean; flows: boolean }) {
  const options: { id: MoveKind; label: string }[] = [
    { id: "all", label: "Todos" },
    ...(flows ? [{ id: "expense" as const, label: "Gastos" }, { id: "income" as const, label: "Ingresos" }] : []),
    ...(groups ? [{ id: "groups" as const, label: "Grupos" }] : []),
  ];
  if (options.length < 2) return null;
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityRole="tablist">
      {options.map((option) => {
        const on = option.id === moves.filter;
        return (
          <Tap key={option.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onMoves({ filter: option.id, category: null })} style={[st.tab, on && st.tabOn]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[st.tabText, on && st.tabTextOn]}>{option.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** El total de los gastos (o ingresos) del mes, cuántos son y sus categorías para quedarse con una. */
function FlowCard({ combined, breakdown, category, onCategory }: { combined: boolean; breakdown: FlowBreakdown; category: string | null; onCategory: (key: string | null) => void }) {
  const [choosing, setChoosing] = useState(false);
  const income = breakdown.kind === "income";
  const color = income ? COLOR.income : COLOR.expense;
  const selected = category ? breakdown.categories.find((c) => c.key === category) : undefined;
  const amount = selected ? selected.amount : breakdown.total;
  const count = selected ? selected.count : breakdown.count;
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ gap: 12, alignItems: "center" }}>
        <View style={[st.flowIcon, { backgroundColor: `${color}1A` }]}>
          <Ionicons name={income ? "arrow-down" : "arrow-up"} size={20} color={color} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={ui.small}>{income ? "Ingresos" : "Gastos"}{combined ? " · Banco y efectivo" : " del mes"}</Text>
          {selected && <Text style={ui.label}>{selected.name}</Text>}
          <Text style={[st.flowTotal, { color }]} numberOfLines={1} adjustsFontSizeToFit>{money(amount)}</Text>
          <Text style={ui.small}>
            {plural(count, income ? "ingreso" : "gasto", income ? "ingresos" : "gastos")}
            {selected && breakdown.total > 0 ? ` · ${Math.round(selected.share * 100)} % de ${money(breakdown.total)}` : ""}
          </Text>
        </View>
      </Row>
      {!selected && breakdown.others > 0 ? (
        <Text style={ui.small}>
          {income ? `Además entraron ${money(breakdown.others)} en abonos de préstamos.` : `Además salieron ${money(breakdown.others)} en préstamos a otros.`}
        </Text>
      ) : null}
      {(breakdown.categories.length > 1 || selected) && (
        <>
          <View style={ui.divider} />
          <Tap accessibilityRole="button" accessibilityState={{ expanded: choosing }}
            accessibilityLabel={selected ? `Cambiar categoría, ${selected.name}` : "Filtrar por categoría"}
            onPress={() => setChoosing(true)} style={[ui.row, { minHeight: 48 }]}>
            <Ionicons name="options-outline" size={20} color={brand.forest} />
            <Text style={[ui.label, { flex: 1, color: brand.forest }]}>
              {selected ? "Cambiar categoría" : "Filtrar por categoría"}
            </Text>
            <Ionicons name="chevron-down" size={18} color={brand.forest} />
          </Tap>
          {choosing && (
            <Sheet visible title={income ? "Ingresos por categoría" : "Gastos por categoría"}
              subtitle={combined ? "Banco y efectivo" : undefined} onClose={() => setChoosing(false)}>
              <View accessibilityRole="radiogroup">
                {[{ key: null, name: "Todas las categorías", color: brand.forest, amount: breakdown.total }, ...breakdown.categories].map(c => {
                  const checked = c.key === (selected?.key ?? null);
                  return (
                    <Tap key={c.key ?? "all"} accessibilityRole="radio" accessibilityState={{ checked }}
                      accessibilityLabel={`${c.name}, ${money(c.amount)}`}
                      onPress={() => { setChoosing(false); onCategory(c.key); }}
                      style={[ui.row, st.category]}>
                      <Ionicons name={checked ? "radio-button-on" : "radio-button-off"} size={22}
                        color={checked ? brand.forest : brand.muted} />
                      <Text style={[ui.label, { flex: 1 }]}>{c.name}</Text>
                      <Text style={[ui.amount, { maxWidth: "48%" }]} adjustsFontSizeToFit numberOfLines={1}>{money(c.amount)}</Text>
                    </Tap>
                  );
                })}
              </View>
            </Sheet>
          )}
        </>
      )}
    </Card>
  );
}

type MovesProps = { data: MyFinance; today: string; onMonth: (delta: number) => void; moves: MoveFilter; onMoves: (moves: MoveFilter) => void };

/** Cómo se describe una fila del estado de cuenta: su categoría, o qué es (y si fue en efectivo). */
function rowSubtitle(row: StatementRow, account?: "bank" | "cash") {
  if (row.transfer) return row.account === "cash" ? (row.kind === "income" ? "Entró al efectivo" : "Salió del efectivo") : row.kind === "income" ? "Entró al banco" : "Salió del banco";
  const base = row.category ?? (row.kind === "income" ? "Ingreso" : "Gasto");
  return account || !row.account ? base : `${base} · ${row.account === "cash" ? "Efectivo" : "Banco"}`;
}

function StatementLine({ row, account }: { row: StatementRow; account?: "bank" | "cash" }) {
  if (row.categoryKey === "bank-interest") return <InterestMovement amount={row.amount} description={row.description} />;
  const color = row.transfer ? brand.muted : row.kind === "income" ? COLOR.income : COLOR.expense;
  return <ManualEntry id={row.id}><Line color={color} title={row.description} subtitle={rowSubtitle(row, account)} value={`${row.kind === "income" ? "+" : "−"}${money(row.amount)}`} valueColor={color} /></ManualEntry>;
}

/** Gastos o Ingresos con efectivo: los de las dos cuentas, por día (llegan armados en `flows_view.days`). */
function flowDaysFor(data: MyFinance, moves: MoveFilter) {
  const days = data.cash_view && (moves.filter === "income" || moves.filter === "expense") ? data.flows_view?.days : undefined;
  return days?.map((day) => ({ ...day, rows: day.rows.filter((row) => passes(row, moves)) })).filter((day) => day.rows.length > 0) ?? null;
}

function FlowDays({ days, today }: { days: { day: string; rows: StatementRow[] }[]; today: string }) {
  if (!days.length) return <Empty pose="notebook" title="Sin movimientos" text="Ningún movimiento coincide con el filtro." />;
  return (
    <>
      {days.map((day) => (
        <Card key={day.day} style={{ gap: 6 }}>
          <Text style={[ui.label, { fontWeight: "800" }]}>{longDay(day.day, today)}</Text>
          {day.rows.map((row) => <StatementLine key={row.id} row={row} />)}
        </Card>
      ))}
    </>
  );
}

/** Con efectivo, Movimientos tiene dos estados de cuenta: la cuenta del banco y el efectivo. */
function Movements(props: MovesProps & Pick<Props, "account" | "onAccount">) {
  const { data, account, onAccount } = props;
  const cash = data.cash_view;
  const picker = cash ? (
    <View style={{ flexDirection: "row", gap: 10 }} accessibilityRole="tablist">
      {([
        { id: "bank" as const, label: data.outlook ? "Total en banco" : "Banco personal", icon: "business-outline" as const, value: data.outlook?.bank ?? cash.bank },
        { id: "cash" as const, label: "Efectivo", icon: "cash-outline" as const, value: cash.cash },
      ]).map((option) => {
        const on = account === option.id;
        return (
          <Tap key={option.id} accessibilityRole="tab" accessibilityLabel={`${option.label}, ${money(option.value)}`} accessibilityState={{ selected: on }} onPress={() => { onAccount(option.id); props.onMoves(ALL_MOVES); }} style={[st.accountCard, on && st.accountCardOn]}>
            <Row style={{ gap: 6 }}>
              <Ionicons name={option.icon} size={15} color={on ? brand.gold : brand.muted} />
              <Text style={[ui.small, { fontWeight: "700" }, on && { color: brand.goldSoft }, { flex: 1 }]}>{option.label}</Text>
            </Row>
            <Text style={[st.accountValue, on && { color: "#FFFFFF" }]} numberOfLines={1} adjustsFontSizeToFit>{money(option.value)}</Text>
          </Tap>
        );
      })}
    </View>
  ) : null;
  // Al anular el último movimiento de una categoría, el total y las filas vuelven juntos a «Todas».
  const { filter, category } = props.moves;
  const breakdown = filter === "income" || filter === "expense" ? data.flows_view?.[filter] : null;
  const moves = category && !breakdown?.categories.some(c => c.key === category)
    ? { filter, category: null } : props.moves;
  const body = cash && account === "cash"
    ? <CashMovements {...props} moves={moves} cash={cash} />
    : data.account_view
      ? <AccountMovements {...props} moves={moves} view={data.account_view} />
      : <BankMovements {...props} moves={moves} />;
  return (
    <>
      {picker}
      {body}
    </>
  );
}

/** El estado de cuenta del efectivo: con lo que empezó el mes, lo que entró y salió, y cada movimiento. */
function CashMovements({ data, today, onMonth, moves, onMoves, cash }: MovesProps & { cash: CashView }) {
  const current = data.month >= today.slice(0, 7);
  const flows = data.flows_view;
  const breakdown = flows && (moves.filter === "income" || moves.filter === "expense") ? flows[moves.filter] : null;
  const flowDays = flowDaysFor(data, moves);
  const days = cash.statement.days;
  return (
    <>
      <MonthNav month={data.month} current={current} onMonth={onMonth} />
      <MonthlyTotals scope="Efectivo" income={cash.income} expense={cash.expense} start={cash.monthStart} end={cash.monthEnd} current={current} />
      <MoveChips moves={moves} onMoves={onMoves} groups={false} flows={!!flows} />
      {breakdown ? <FlowCard combined={!!data.cash_view} breakdown={breakdown} category={moves.category} onCategory={(category) => onMoves({ ...moves, category })} /> : null}
      {flowDays ? (
        <FlowDays days={flowDays} today={today} />
      ) : days.length === 0 ? (
        <Empty pose="notebook" title="Sin movimientos en efectivo" text="Al anotar un gasto o un ingreso, elige «Efectivo»." />
      ) : (
        days.map((day) => (
          <Card key={day.day} style={{ gap: 6 }}>
            <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <Text style={[ui.label, { fontWeight: "800", flexShrink: 1 }]}>{longDay(day.day, today)}</Text>
              {day.closing !== null ? <Text style={[ui.small, { marginLeft: 8 }]}>Quedó {money(day.closing)}</Text> : null}
            </Row>
            {day.rows.map((row) => <StatementLine key={row.id} row={row} account="cash" />)}
          </Card>
        ))
      )}
    </>
  );
}

function BankMovements({ data, today, onMonth, moves, onMoves }: MovesProps) {
  const view = data.statement_view;
  const current = data.month >= today.slice(0, 7);
  // Con grupos vinculados, el estado de cuenta es el de TODA la cuenta del banco (como la web).
  if (data.account_view) return <AccountMovements data={data} view={data.account_view} today={today} onMonth={onMonth} moves={moves} onMoves={onMoves} />;
  const flows = data.flows_view;
  const breakdown = flows && (moves.filter === "income" || moves.filter === "expense") ? flows[moves.filter] : null;
  const flowDays = flowDaysFor(data, moves);
  const days = (view?.days ?? []).map((day) => ({ ...day, rows: day.rows.filter((row) => passes(row, moves)) })).filter((day) => day.rows.length > 0);
  return (
    <>
      <MonthNav month={data.month} current={current} onMonth={onMonth} />
      <MonthlyTotals scope={data.cash_view ? "Banco y efectivo" : undefined} income={Number(data.summary.income)} expense={Number(data.summary.expense)} current={current} />
      <MoveChips moves={moves} onMoves={onMoves} groups={false} flows={!!flows} />
      {breakdown ? <FlowCard combined={!!data.cash_view} breakdown={breakdown} category={moves.category} onCategory={(category) => onMoves({ ...moves, category })} /> : null}
      {flowDays ? (
        <FlowDays days={flowDays} today={today} />
      ) : days.length === 0 ? (
        <Empty
          pose="notebook" title="Sin movimientos"
          text={view?.days.length ? "Ningún movimiento coincide con el filtro." : current ? "Usa los botones Gasto e Ingreso para anotar lo que pasa con tu dinero." : "Este mes no tiene movimientos."}
        />
      ) : (
        days.map((day) => (
          <Card key={day.day} style={{ gap: 6 }}>
            <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <Text style={[ui.label, { fontWeight: "800", flexShrink: 1 }]}>{longDay(day.day, today)}</Text>
              {day.closing !== null ? <Text style={[ui.small, { marginLeft: 8 }]}>Saldo {money(day.closing)}</Text> : null}
            </Row>
            {day.rows.map((row) => <StatementLine key={row.id} row={row} account="bank" />)}
          </Card>
        ))
      )}
    </>
  );
}

/** Mantiene los controles en su sitio sin atribuir al mes nuevo cifras de otro período. */
export function PendingMonth({ month, today, onMonth, account, cash, failure }: Pick<Props, "today" | "onMonth" | "account"> & { month: string; cash: boolean; failure?: React.ReactNode }) {
  return (
    <>
      <PrimaryButton label="Registrar movimiento" disabled onPress={() => {}} />
      {cash && (
        <Row style={{ gap: 10 }}>
          {(["bank", "cash"] as const).map(id => (
            <View key={id} style={[st.accountCard, account === id && st.accountCardOn]}>
              <Text style={[ui.small, account === id && { color: brand.goldSoft }]}>{id === "cash" ? "Efectivo" : "Banco"}</Text>
              <Text style={[st.accountValue, account === id && { color: "white" }]}>—</Text>
            </View>
          ))}
        </Row>
      )}
      <MonthNav month={month} current={month >= today.slice(0, 7)} onMonth={onMonth} />
      {failure ?? <Card>
        <Row style={{ justifyContent: "center", gap: 10 }}>
          <ActivityIndicator color={brand.forest} />
          <Text style={ui.small}>Consultando movimientos…</Text>
        </Row>
      </Card>}
    </>
  );
}

function MonthNav({ month, current, onMonth }: { month: string; current: boolean; onMonth: (delta: number) => void }) {
  return (
    <View style={st.monthNav}>
      <Tap accessibilityRole="button" accessibilityLabel="Mes anterior" onPress={() => onMonth(-1)} style={st.monthArrow} hitSlop={6}>
        <Ionicons name="chevron-back" size={22} color={brand.forest} />
      </Tap>
      <Text style={st.monthTitle}>{monthTitle(month)}</Text>
      <Tap accessibilityRole="button" accessibilityLabel="Mes siguiente" disabled={current} onPress={() => onMonth(1)} style={[st.monthArrow, current && { opacity: 0.3 }]} hitSlop={6}>
        <Ionicons name="chevron-forward" size={22} color={brand.forest} />
      </Tap>
    </View>
  );
}

/**
 * Estado de cuenta de toda la cuenta del banco (AccountMovementsPanel de la web): lo propio y
 * cada pago de los grupos vinculados, con el saldo de la cuenta y la multa al Fondo SOMA debajo.
 */
function AccountMovements({ data, view, today, onMonth, moves, onMoves }: Omit<MovesProps, "data"> & { data: MyFinance; view: AccountView }) {
  const current = data.month >= today.slice(0, 7);
  const filter = moves.filter;
  const flows = data.flows_view;
  const breakdown = flows && (filter === "income" || filter === "expense") ? flows[filter] : null;
  const flowDays = flowDaysFor(data, moves);
  const days = view.days
    .map((day) => ({ ...day, items: day.items.filter((item) => (filter === "groups" ? item.type === "group" : item.type === "personal" ? passes(item, moves) : filter === "all")) }))
    .filter((day) => day.items.length > 0);
  return (
    <>
      <MonthNav month={data.month} current={current} onMonth={onMonth} />
      <MonthlyTotals scope="Banco con grupos" income={view.income} expense={view.expense} start={view.monthStart} end={view.monthEnd} current={current}>
        <Text style={ui.small}>Incluye grupos y SOMA. Los registros de grupo se corrigen en su origen.</Text>
        {view.somaFines > 0 ? <Text style={ui.small}>Multas a SOMA · {money(view.somaFines)} sin cambio de saldo</Text> : null}
      </MonthlyTotals>
      <MoveChips moves={moves} onMoves={onMoves} groups flows={!!flows} />
      {breakdown ? <FlowCard combined={!!data.cash_view} breakdown={breakdown} category={moves.category} onCategory={(category) => onMoves({ ...moves, category })} /> : null}
      {flowDays ? (
        <FlowDays days={flowDays} today={today} />
      ) : days.length === 0 ? (
        <Empty pose="notebook" title="Sin movimientos" text={view.days.length ? "Ningún movimiento coincide con el filtro." : "Este mes no tiene movimientos."} />
      ) : (
        days.map((day) => (
          <Card key={day.day} style={{ gap: 6 }}>
            <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <Text style={[ui.label, { fontWeight: "800", flexShrink: 1 }]}>{longDay(day.day, today)}</Text>
              <Text style={[ui.small, { marginLeft: 8 }]}>Saldo {money(day.closing)}</Text>
            </Row>
            {day.items.map((item) => (
              <MovementLine key={item.id} item={item} />
            ))}
          </Card>
        ))
      )}
    </>
  );
}

// ------------------------------------------------------------------ planes
const concepts: Record<string, string> = {
  fee: "Cuotas", adminFee: "Administración", agasajo: "Agasajo", loan_capital: "Capital de préstamos",
  loan_interest: "Interés de préstamos", activity: "Actividades",
};

function Planner({ data, open, today, goals, initialKind }: Pick<Props, "data" | "today" | "open"> & { goals: boolean; initialKind?: Props["agendaKind"] }) {
  const [period, setPeriod] = useState("");
  const [details, toggle] = useState(false);
  const [expanded, expand] = useState("");
  const months = data.outlook?.months ?? [];
  const m = months.find(month => month.month === period);
  const [kind, filter] = useState(initialKind);
  const [show, select] = useState(goals ? "goal" : "all");
  const block = data.goals;
  const all = agendaItems(data, today, m);
  const free = m?.free ?? block?.free;
  const risk = m?.movements.find(v => v.balance < 0);
  const choose = (month: string) => {
    setPeriod(month);
    toggle(false);
    expand("");
    filter(undefined);
  };
  const items = all.filter(i => kind
    ? !i.goal && i.kind === kind && (i.obligation ? i.obligation.reminder_due : i.date <= today)
    : show === "all" || (i.goal ? show === "goal" : i.kind === show));
  return (
    <>
      {!!months.length && (
        <Row style={{ gap: 8 }}>
          <Tap accessibilityRole="button" accessibilityLabel="Todas las fechas" accessibilityState={{ selected: !m }}
            onPress={() => choose("")} style={[st.period, !m && st.periodOn]}>
            <Ionicons name="calendar-outline" size={17} color={!m ? "white" : brand.forest} />
            <Text style={[st.periodName, !m && st.periodTextOn]}>Todas</Text>
          </Tap>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 7 }}>
            {months.map(({ month }) => {
              const active = month === m?.month;
              return <Tap key={month} accessibilityRole="button" accessibilityState={{ selected: active }}
                accessibilityLabel={monthTitle(month)} onPress={() => choose(month)} style={[st.period, active && st.periodOn]}>
                <Text style={[st.periodName, active && st.periodTextOn]}>{monthShort(Number(month.slice(5)) - 1)}</Text>
                <Text style={[ui.small, active && st.periodTextOn]}>{month.slice(0, 4)}</Text>
              </Tap>;
            })}
          </ScrollView>
        </Row>
      )}
      {free != null && (
        <View style={{ backgroundColor: brand.forest, borderRadius: 22, padding: 18, gap: 10 }}>
          <Tap accessibilityRole="button" disabled={!m} accessibilityState={{ expanded: details }}
            onPress={() => toggle(!details)} style={st.agendaBetween}>
            <View style={{ flex: 1 }}>
              <Text style={ui.heroText}>{m ? `${free < 0 ? "Faltaría" : "Libre estimado"} al cerrar ${monthTitle(m.month)}` : free < 0 ? "Te falta cubrir" : "Libre para usar hoy"}</Text>
              <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: display, fontSize: 32, color: free < 0 ? "#FFC1B7" : "#FFFFFF" }}>{money(Math.abs(free))}</Text>
            </View>
            {m && <Ionicons name={details ? "chevron-up-circle-outline" : "chevron-down-circle-outline"} size={26} color="white" />}
          </Tap>
          <Row style={{ gap: 12, borderTopWidth: 1, borderColor: "#ffffff40", paddingTop: 10 }}>
            {[
              [m ? "Por pagar" : "Para deudas", money(m?.expense ?? block?.reservedDebt ?? 0)],
              [m ? "Por recibir" : "En metas", money(m?.income ?? block?.totalSaved ?? 0)],
            ].map(([label, value]) => (
              <View key={label} style={{ flex: 1 }}>
                <Text style={ui.heroText}>{label}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[ui.amount, { color: "#FFFFFF" }]}>{value}</Text>
              </View>
            ))}
          </Row>
          {m && details && (
            <>
              {[
                ["Mi banco al cierre", money(m.ownBank)],
                ["Efectivo", money(data.cash_view?.cash ?? 0)],
                ["Apartado en metas", reservedAmount(m.reserved)],
                ["Para pagos posteriores", reservedAmount(m.reservedDebt ?? 0)],
              ].map(([label, value]) => (
                <Row key={label} style={st.agendaBetween}>
                  <Text style={[ui.heroText, { flex: 1 }]}>{label}</Text><Text style={ui.heroText}>{value}</Text>
                </Row>
              ))}
              <Text style={ui.heroText}>Incluye aportes sugeridos a metas. Los pagos del mes ya están descontados del banco estimado.</Text>
            </>
          )}
        </View>
      )}
      {risk && <Text style={ui.fine}>El {longDay(risk.date, today)} tu parte del banco podría quedar en negativo. Revisa las fechas de pago.</Text>}
      <Row>
        <ActionButton icon="add-circle-outline" label="Agregar a la agenda" onPress={() => open({ type: "plan", kind: show === "income" ? "income" : "expense", month: m?.month, savingGoal: show === "goal" })} />
      </Row>
      {kind ? <GhostButton label="Ver toda la agenda" onPress={() => filter(undefined)} /> :
        <Chips items={[{ key: "all", label: "Todo" }, { key: "expense", label: "Deudas" }, { key: "goal", label: "Metas" }, { key: "income", label: "Ingresos" }]} selected={show} onPick={select} />}
      {!items.length && kind ? <Text style={ui.small}>Todo al día en esta categoría.</Text> : items.length === 0 ? (
        <Empty pose="calendar" title="Sin pendientes aquí" text="Agrega una deuda, una meta de ahorro o un ingreso previsto." />
      ) : (
        items.map((item) => {
          if (item.goal) return <GoalCard key={item.key} goal={item.goal} suggested={item.suggested} today={today} open={open} />;
          if (item.future) return (
            <Card key={item.key}>
              <Line title={item.description} color={item.kind === "income" ? COLOR.income : COLOR.payable}
                subtitle={`${longDay(item.date, today)} · ${item.kind === "income" ? "Ingreso previsto" : "Cuota prevista"}`}
                value={`${item.kind === "income" ? "+" : "−"}${money(item.amount)}`} />
              <Tap accessibilityRole="button" onPress={() => choose("")} style={{ paddingVertical: 10 }}>
                <Text style={{ color: brand.forest, fontWeight: "700" }}>Ver vencimientos activos</Text>
              </Tap>
            </Card>
          );
          const late = item.date < today;
          const income = item.kind === "income";
          const paid = Number((item.plan ?? item.obligation)?.partial_paid ?? 0);
          return (
            <Card key={item.key} style={late ? { borderWidth: 1.5, borderColor: "#F2C4BC" } : undefined}>
              <Row style={{ alignItems: "flex-start" }}>
                <View style={[st.tag, { backgroundColor: income ? COLOR.receivable : COLOR.payable }]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={ui.label}>{item.description}</Text>
                  <Text style={[ui.small, late && { color: "#B42318", fontWeight: "700" }]}>
                    {late ? "Atrasado · " : ""}
                    {income ? "Ingreso" : "Deuda"} · {longDay(item.date, today)}
                    {item.repeats ? " · se repite" : ""}
                  </Text>
                </View>
                <Text style={[ui.amount, { color: income ? COLOR.income : brand.ink }]}>{income ? "+" : ""}{money(item.amount)}</Text>
              </Row>
              {paid > 0 && (
                <View style={{ gap: 6 }}>
                  <Bar pct={100 * paid / (paid + item.amount)} color={brand.forest} track="#E6F3EC" />
                  <Text style={ui.small}>Abonado {money(paid)} de {money(paid + item.amount)} · Pendiente {money(item.amount)}</Text>
                </View>
              )}
              <Row style={{ gap: 8, flexWrap: "wrap" }}>
                {item.obligation ? (
                  <>
                    <SmallButton primary wide label={income ? "Ya lo recibí" : "Pagar o abonar"} onPress={() => open({ type: "confirmObligation", obligation: item.obligation! })} />
                    <SmallButton label="Más tarde" onPress={() => open({ type: "postponeObligation", obligation: item.obligation! })} />
                    <SmallButton label={item.repeats ? "Detener serie" : "Quitar"} danger onPress={() => open({ type: "deleteObligation", obligation: item.obligation! })} />
                  </>
                ) : (
                  <>
                    <SmallButton primary wide label={income ? "Ya lo recibí" : "Pagar o abonar"} onPress={() => open({ type: "completePlan", plan: item.plan! })} />
                    {!paid && <SmallButton label="Editar" onPress={() => open({ type: "plan", kind: item.kind, plan: item.plan })} />}
                    <SmallButton label={paid ? "Cancelar saldo" : "Cancelar"} danger onPress={() => open({ type: "cancelPlan", plan: item.plan! })} />
                  </>
                )}
              </Row>
            </Card>
          );
        })
      )}
      {m && details && m.groups.length > 0 && (
        <Card>
          <Text style={ui.label}>Cobros de grupos · fuera de tu dinero libre</Text>
          {m.groups.map(g => (
            <View key={g.id}>
              <Tap accessibilityRole="button" accessibilityState={{ expanded: expanded === g.id }} onPress={() => expand(expanded === g.id ? "" : g.id)}>
                <Line title={g.name} subtitle={expanded === g.id ? "Ocultar desglose" : "Ver desglose"} color="#467FA3" value={`+${money(g.amount)}`} />
              </Tap>
              {expanded === g.id && g.details.map(v => (
                <Row key={v.concept} style={st.agendaBetween}>
                  <Text style={ui.small}>{concepts[v.concept] ?? v.concept}</Text><Text style={ui.label}>{money(v.amount)}</Text>
                </Row>
              ))}
            </View>
          ))}
          <Text style={ui.small}>Banco con grupos y SOMA al cierre · {money(m.bank)}</Text>
        </Card>
      )}
    </>
  );
}

// ------------------------------------------------------------------ metas
function GoalCard({ goal, suggested, today, open }: { goal: Goal; suggested?: number; today: string; open: (dialog: Dialog) => void }) {
  const p = goal.plan;
  const pct = Math.round(p.progress * 100);
  return (
    <Card>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={ui.label}>{goal.name}</Text>
          <Text style={ui.small}>
            {p.achieved ? "Meta completa" : `Meta · faltan ${money(p.remaining)}`}
            {goal.target_on ? ` · para el ${longDay(dateOnly(goal.target_on), today)}` : ""}
          </Text>
        </View>
        <Text style={[ui.amount, { color: "#8A6A1F" }]}>{pct} %</Text>
      </Row>
      <Bar pct={Math.min(pct, 100)} color={brand.gold} track="#EFE7D1" />
      <Text style={ui.text}>
        {money(p.saved)} de {money(Number(goal.target_amount))}
        {suggested ? ` · aporte sugerido ${money(suggested)}` : !p.achieved && p.perMonth ? ` · aparta ${money(p.perMonth)} al mes` : ""}
      </Text>
      {p.late ? <Text style={ui.fine}>La fecha ya pasó: puedes cambiarla en Editar.</Text> : null}
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        {!p.achieved ? <SmallButton primary label="Apartar" onPress={() => open({ type: "goalMove", goal, kind: "deposit" })} /> : null}
        {p.saved > 0 ? <SmallButton label="Sacar" onPress={() => open({ type: "goalMove", goal, kind: "withdrawal" })} /> : null}
        <SmallButton label="Editar" onPress={() => open({ type: "goal", goal })} />
        <SmallButton label="Archivar" danger onPress={() => open({ type: "archiveGoal", goal })} />
        <SmallButton wide label="Convertir en deuda" onPress={() => open({ type: "goalDebt", goal })} />
      </Row>
    </Card>
  );
}

// ------------------------------------------------------------------ me deben
function Loans({ data, today, open }: { data: MyFinance; today: string; open: (dialog: Dialog) => void }) {
  const active = data.loans.filter((loan) => Number(loan.outstanding_amount) > 0);
  return (
    <>
      <ActionButton icon="hand-left-outline" label="Le presté a alguien" onPress={() => open({ type: "loan" })} />
      {active.length === 0 ? (
        <Empty title="Nadie te debe" text="Si le prestas dinero a alguien, anótalo aquí y registra cada abono." />
      ) : (
        active.map((loan) => <LoanCard key={loan.id} loan={loan} today={today} open={open} />)
      )}
    </>
  );
}

function LoanCard({ loan, today, open }: { loan: PersonalLoan; today: string; open: (dialog: Dialog) => void }) {
  const outstanding = Number(loan.outstanding_amount);
  return (
    <Card style={loan.reminder_due ? { borderWidth: 1.5, borderColor: "#D9C9F2" } : undefined}>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={[st.tag, { backgroundColor: COLOR.receivable }]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={ui.label}>{loan.borrower_name}</Text>
          <Text style={ui.small}>
            Le prestaste {money(Number(loan.original_amount))} el {longDay(dateOnly(loan.lent_on), today)}
            {loan.description ? ` · ${loan.description}` : ""}
          </Text>
          {loan.reminder_due ? <Text style={[ui.small, { color: COLOR.receivable, fontWeight: "700" }]}>Ya es momento de cobrar</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={ui.small}>Te debe</Text>
          <Text style={[ui.amount, { color: COLOR.receivable }]}>{money(outstanding)}</Text>
        </View>
      </Row>
      {loan.payments.length ? (
        <Text style={ui.small}>
          {plural(loan.payments.length, "abono", "abonos")} · el último el {longDay(dateOnly(loan.payments[0].paid_on), today)}
        </Text>
      ) : null}
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <SmallButton primary label="Me devolvió" onPress={() => open({ type: "loanPayment", loan })} />
        <SmallButton label="Recordar después" onPress={() => open({ type: "postponeLoan", loan })} />
      </Row>
    </Card>
  );
}

// ------------------------------------------------------------------ piezas
function MonthlyTotals({ scope, income, expense, start, end, current, children }: {
  scope?: string; income: number; expense: number; start?: number | null; end?: number | null;
  current: boolean; children?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const detail = start != null && end != null;
  return (
    <Card style={{ gap: 10, paddingVertical: 12 }}>
      {scope && <Text style={ui.eyebrow}>{scope}</Text>}
      <Tap accessibilityRole={detail ? "button" : undefined} accessibilityState={detail ? { expanded } : undefined}
        accessibilityLabel={detail ? `Entró ${money(income)}, salió ${money(expense)}. ${expanded ? "Ocultar" : "Ver"} saldos del mes` : undefined}
        disabled={!detail} onPress={() => setExpanded(!expanded)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {([["Entró", income, COLOR.income], ["Salió", expense, COLOR.expense]] as const).map(([label, value, color]) => (
          <View key={label} style={{ flex: 1 }}>
            <Text style={ui.small}>{label}</Text>
            <Text style={[st.metricValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>{money(value)}</Text>
          </View>
        ))}
        {detail ? <Ionicons name={expanded ? "chevron-up" : "chevron-down"} color={brand.muted} size={18} /> : null}
      </Tap>
      {expanded && detail ? (
        <>
          <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <Text style={ui.small}>Inicio {money(start)}</Text><Text style={ui.small}>{current ? "Hoy" : "Cierre"} {money(end)}</Text>
          </Row>
          {children}
        </>
      ) : null}
    </Card>
  );
}

function Line({ color, title, subtitle, value, valueColor }: { color: string; title: string; subtitle: string; value: string; valueColor?: string }) {
  return (
    <View accessible style={st.line}>
      <View style={[st.tag, { backgroundColor: color }]} />
      <View style={{ flexGrow: 1, flexBasis: 128, gap: 2 }}>
        <Text style={ui.label}>{title}</Text>
        <Text style={ui.small}>{subtitle}</Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[ui.amount, st.lineAmount, valueColor ? { color: valueColor } : null]}>{value}</Text>
    </View>
  );
}

function ActionButton({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={st.action}>
      <Ionicons name={icon} size={19} color={brand.forest} />
      <Text style={st.actionText}>{label}</Text>
    </Tap>
  );
}

function SmallButton({ label, onPress, primary, danger, wide }: { wide?: boolean; label: string; onPress: () => void; primary?: boolean; danger?: boolean }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={[st.small, wide && { flexBasis: "100%" }, primary && st.smallPrimary]}>
      <Text style={[st.smallText, primary && { color: "#FFFFFF" }, danger && { color: "#B42318" }]}>{label}</Text>
    </Tap>
  );
}

const st = StyleSheet.create({
  page: { gap: 14 },
  hiddenPage: { position: "absolute", top: ui.content.padding, opacity: 0, gap: 14, left: ui.content.padding, right: ui.content.padding },
  period: { minWidth: 62, minHeight: 56, paddingHorizontal: 10, paddingVertical: 6, alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: 15, borderWidth: 1, borderColor: brand.line },
  periodOn: { backgroundColor: brand.forest, borderColor: brand.forest },
  periodName: { color: brand.ink, fontSize: 15, fontWeight: "700" },
  periodTextOn: { color: "white" },
  agendaBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  accountCard: { flex: 1, minHeight: 64, gap: 4, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "rgba(19,37,26,0.08)" },
  accountCardOn: { backgroundColor: brand.forest, borderColor: brand.forest },
  accountValue: { fontFamily: display, fontSize: 19, color: brand.ink },
  flowIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  flowTotal: { fontFamily: display, fontSize: 28 },
  category: { minHeight: 60, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: brand.line },
  pending: { backgroundColor: "#FBF1DD", borderWidth: 1, borderColor: "#EAD7A6" },
  pendingIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#F3E2B8", alignItems: "center", justifyContent: "center" },
  pendingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#EAD7A6" },
  pendingAmount: { fontFamily: display, fontSize: 16 },
  pendingError: { color: "#B42318", fontSize: 13, fontWeight: "600", marginTop: 2 },
  pendingRemove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  heroButton: { flex: 1, minHeight: 50, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.14)" },
  heroButtonText: { fontFamily: display, fontSize: 17, color: "#FFFFFF" },
  tab: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, backgroundColor: "#EBE8DE" },
  tabOn: { backgroundColor: brand.forest },
  tabText: { fontSize: 14, fontWeight: "700", color: brand.muted },
  tabTextOn: { color: "#FFFFFF" },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthArrow: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  monthTitle: { flexShrink: 1, textAlign: "center", fontFamily: display, fontSize: 20, color: brand.ink, textTransform: "capitalize" },
  metricValue: { fontFamily: display, fontSize: 22 },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4, paddingVertical: 6 },
  lineAmount: { marginLeft: "auto", maxWidth: "100%", fontVariant: ["tabular-nums"] },
  tag: { width: 6, alignSelf: "stretch", borderRadius: 3, minHeight: 36 },
  action: { flex: 1, paddingVertical: 10, minHeight: 52, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: brand.forest, paddingHorizontal: 10 },
  actionText: { fontFamily: display, fontSize: 16, color: brand.forest, textAlign: "center", flexShrink: 1 },
  // Los botones de una tarjeta se reparten el ancho: ninguno queda solo en una segunda fila.
  small: { flexGrow: 1, flexBasis: 0, minWidth: 72, minHeight: 44, borderRadius: 14, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#F1EFE7" },
  smallPrimary: { backgroundColor: brand.forest },
  smallText: { fontSize: 15, fontWeight: "700", color: brand.forest, textAlign: "center" },
});
