"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Building2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flag, HandCoins, Landmark, Banknote, Sprout } from "lucide-react";
import { BigMoney, Card, Eyebrow, Hero, Segmented } from "@/components/user/panel/ui";
import { longDay } from "@/lib/memberPanel";
import {
  buildMobileAccountStatement, buildMobileCash, buildMobileFlows, buildMobilePersonalOverview, buildMobilePersonalStatement, buildMobileSomaFund,
  type MobileMovementItem, type MobileStatementRow,
} from "@/lib/mobilePersonalView";
import type { FlowBreakdown } from "./statement";
import { COLOR, Icon, money, monthTitle, MovementLine, plural, RemoveButton } from "./memberKit";
import { CONCEPT_LABEL } from "./planner";
import { ecuadorToday } from "./format";
import { InterestPanel } from "./InterestPanel";
import type { Dashboard, FlowPreset, Goal, Obligation, PageActions, PersonalLoan, Plan } from "./types";
import { SomaMascot, type MascotPose } from "@/components/ui/SomaMascot";

// Las pestañas de «Mis finanzas» del socio en el celular, como la app
// (mobile/src/member/MemberFinance.tsx y finance/Overview.tsx): Movimientos, Planificar (proyección,
// agenda y metas), Me deben, Interés y Fondos de SOMA. Las cifras salen de las mismas funciones que
// usa la app (`mobilePersonalView.ts`) o llegan calculadas del backend: aquí solo se dibuja.

const dateOnly = (value: string) => value.slice(0, 10);
const muted = "text-sm text-[#4B5A50]";

// ------------------------------------------------------------------ piezas
function MonthNav({ month, current, onMonth }: { month: string; current: boolean; onMonth: (delta: number) => void }) {
  const arrow = "press flex h-[46px] w-[46px] items-center justify-center rounded-full bg-white text-[#1E4D2B] disabled:opacity-30";
  return (
    <div className="flex items-center justify-between">
      <button type="button" aria-label="Mes anterior" onClick={() => onMonth(-1)} className={arrow}><ChevronLeft className="h-[22px] w-[22px]" aria-hidden /></button>
      <p className="font-display text-xl font-extrabold text-[#13251A]">{monthTitle(month)}</p>
      <button type="button" aria-label="Mes siguiente" disabled={current} onClick={() => onMonth(1)} className={arrow}><ChevronRight className="h-[22px] w-[22px]" aria-hidden /></button>
    </div>
  );
}

function Empty({ title, text, pose }: { title: string; text: string; pose?: MascotPose }) {
  return (
    <div className="rounded-[26px] bg-[#E9F1EA] px-6 py-8 text-center">
      {pose && <SomaMascot pose={pose} size={112} className="mx-auto mb-1" />}
      <p className="font-display text-[19px] font-extrabold text-[#1E4D2B]">{title}</p>
      <p className="mt-1 text-sm text-[#4B5A50]">{text}</p>
    </div>
  );
}

function ActionButton({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press flex min-h-[52px] w-full flex-1 items-center justify-center gap-2 rounded-[18px] border-[1.5px] border-[#1E4D2B] bg-white px-2.5 font-display text-base font-extrabold text-[#1E4D2B]">
      {icon}<span className="text-center">{label}</span>
    </button>
  );
}

function SmallButton({ label, onClick, primary, danger }: { label: string; onClick: () => void; primary?: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={`press min-h-11 min-w-[72px] flex-1 basis-0 rounded-[14px] px-2 text-[15px] font-bold ${primary ? "bg-[#1E4D2B] text-white" : `bg-[#F1EFE7] ${danger ? "text-[#B42318]" : "text-[#1E4D2B]"}`}`}>
      {label}
    </button>
  );
}

/** Franja de color + título + detalle + monto, como `Line` de la app. */
function Line({ color, title, subtitle, value, valueColor, after }: { color: string; title: string; subtitle: string; value: string; valueColor?: string; after?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-1.5 self-stretch rounded-full" style={{ backgroundColor: color, minHeight: 36 }} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className={muted}>{subtitle}</p>
      </div>
      <p className="shrink-0 font-bold tabular-nums" style={valueColor ? { color: valueColor } : undefined}>{value}</p>
      {after}
    </div>
  );
}

/** Lo que entró y salió en el mes; al tocarlo, con cuánto empezó y terminó. */
function MonthlyTotals({ income, expense, start, end, current, children }: { income: number; expense: number; start?: number | null; end?: number | null; current: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const detail = start != null && end != null;
  const figures = (
    <>
      {([["Entró", income, COLOR.income], ["Salió", expense, COLOR.expense]] as const).map(([label, value, color]) => (
        <span key={label} className="min-w-0 flex-1">
          <span className={`block ${muted}`}>{label}</span>
          <span className="block font-display text-[22px] font-extrabold tabular-nums" style={{ color }}>{money(value)}</span>
        </span>
      ))}
    </>
  );
  return (
    <Card className="!py-3">
      {detail ? (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 text-left">
          {figures}
          {open ? <ChevronUp className="h-[18px] w-[18px] text-[#4B5A50]" aria-hidden /> : <ChevronDown className="h-[18px] w-[18px] text-[#4B5A50]" aria-hidden />}
        </button>
      ) : <div className="flex items-center gap-2.5">{figures}</div>}
      {open && detail && (
        <div className="mt-2.5 space-y-1">
          <div className={`flex justify-between ${muted}`}><span>Inicio {money(start)}</span><span>{current ? "Hoy" : "Cierre"} {money(end)}</span></div>
          {children}
        </div>
      )}
    </Card>
  );
}

function InterestLine({ interest }: { interest: { total: number; count: number } }) {
  return (
    <Card className="!py-3.5">
      <div className="flex items-center gap-3">
        <Sprout className="h-5 w-5 shrink-0" style={{ color: COLOR.income }} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Interés del banco</p>
          <p className={muted}>{plural(interest.count, "día", "días")} este mes</p>
        </div>
        <p className="shrink-0 font-bold tabular-nums" style={{ color: COLOR.income }}>+{money(interest.total)}</p>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ movimientos
type MoveKind = "all" | "income" | "expense" | "groups";
type MoveFilter = { filter: MoveKind; category: string | null };
const ALL: MoveFilter = { filter: "all", category: null };

const passes = (row: { flow: "income" | "expense" | null; categoryKey: string }, moves: MoveFilter) =>
  moves.filter === "all" ? true : moves.filter === "groups" ? false : row.flow === moves.filter && (!moves.category || row.categoryKey === moves.category);

function MoveChips({ moves, onMoves, groups }: { moves: MoveFilter; onMoves: (m: MoveFilter) => void; groups: boolean }) {
  const options: { id: MoveKind; label: string }[] = [{ id: "all", label: "Todos" }, { id: "expense", label: "Gastos" }, { id: "income", label: "Ingresos" }, ...(groups ? [{ id: "groups" as const, label: "Grupos" }] : [])];
  return (
    <div role="tablist" aria-label="Filtrar movimientos" className="flex gap-1.5">
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={o.id === moves.filter} onClick={() => onMoves({ filter: o.id, category: null })}
          className={`press min-h-11 flex-1 rounded-full px-1 text-sm font-bold ${o.id === moves.filter ? "bg-[#1E4D2B] text-white" : "bg-[#EBE8DE] text-[#4B5A50]"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** El total de los gastos (o ingresos) del mes y sus categorías para quedarse con una. */
function FlowCard({ breakdown, category, onCategory }: { breakdown: FlowBreakdown; category: string | null; onCategory: (key: string | null) => void }) {
  const income = breakdown.kind === "income";
  const color = income ? COLOR.income : COLOR.expense;
  const selected = category ? breakdown.categories.find((c) => c.key === category) : undefined;
  const count = selected ? selected.count : breakdown.count;
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Icon icon={income ? ArrowDown : ArrowUp} color={color} />
        <div className="min-w-0 flex-1">
          <p className={muted}>{selected ? selected.name : income ? "Total de ingresos" : "Total de gastos"}</p>
          <p className="font-display text-[28px] font-extrabold tabular-nums" style={{ color }}>{money(selected ? selected.amount : breakdown.total)}</p>
          <p className={muted}>
            {plural(count, income ? "ingreso" : "gasto", income ? "ingresos" : "gastos")}
            {selected && breakdown.total > 0 ? ` · ${Math.round(selected.share * 100)} % de ${money(breakdown.total)}` : ""}
          </p>
        </div>
      </div>
      {!selected && breakdown.others > 0 && (
        <p className={`mt-2 ${muted}`}>{income ? `Además entraron ${money(breakdown.others)} de interés del banco y abonos de préstamos.` : `Además salieron ${money(breakdown.others)} en préstamos a otros.`}</p>
      )}
      {breakdown.categories.length > 1 && (
        <div className="-mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1">
          {[{ key: null as string | null, name: "Todas", color: "#13251A", amount: null as number | null }, ...breakdown.categories].map((c) => {
            const on = c.key === category;
            return (
              <button key={c.key ?? "all"} type="button" aria-pressed={on} onClick={() => onCategory(on ? null : c.key)}
                className={`press inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold ${on ? "bg-[#13251A] text-white" : "bg-[#F1EFE7] text-[#13251A]"}`}>
                {c.amount !== null && <span className="h-[9px] w-[9px] rounded-full" style={{ backgroundColor: c.color }} aria-hidden />}
                {c.name}
                {c.amount !== null && <span className={`font-normal ${on ? "text-white/80" : "text-[#4B5A50]"}`}>{money(c.amount)}</span>}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function rowSubtitle(row: MobileStatementRow, account: "bank" | "cash" | null) {
  if (row.transfer) return row.account === "cash" ? (row.kind === "income" ? "Entró al efectivo" : "Salió del efectivo") : row.kind === "income" ? "Entró al banco" : "Salió del banco";
  const base = row.category ?? (row.kind === "income" ? "Ingreso" : "Gasto");
  return row.account === "cash" && account !== "cash" ? `${base} · Efectivo` : base;
}

function StatementLine({ row, account }: { row: MobileStatementRow; account: "bank" | "cash" | null }) {
  const color = row.transfer ? "#4B5A50" : row.kind === "income" ? COLOR.income : COLOR.expense;
  return <Line color={color} title={row.description} subtitle={rowSubtitle(row, account)} value={`${row.kind === "income" ? "+" : "−"}${money(row.amount)}`} valueColor={color}
    after={<RemoveButton id={row.id} label={`${row.description}, ${money(row.amount)}`} />} />;
}

function DayCard({ day, today, right, children }: { day: string; today: string; right?: string | null; children: ReactNode }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <p className="font-extrabold">{longDay(day, today)}</p>
        {right && <p className={`shrink-0 ${muted}`}>{right}</p>}
      </div>
      <div className="mt-1">{children}</div>
    </Card>
  );
}

export function MemberMovements({ data, month, onMonth, preset }: { data: Dashboard; month: string; onMonth: (delta: number) => void; preset: FlowPreset | null }) {
  const today = ecuadorToday();
  const current = month >= today.slice(0, 7);
  const [moves, setMoves] = useState<MoveFilter>(preset ? { filter: preset.kind, category: preset.category } : ALL);
  const [account, setAccount] = useState<"bank" | "cash">("bank");
  const views = useMemo(() => {
    const transactions = data.transactions ?? [];
    return { cash: buildMobileCash(data), whole: buildMobileAccountStatement(data), own: buildMobilePersonalStatement(transactions), flows: buildMobileFlows(transactions) };
  }, [data]);
  const { cash, whole, own, flows } = views;
  const breakdown = moves.filter === "income" || moves.filter === "expense" ? flows[moves.filter] : null;
  // Gastos o Ingresos con efectivo: los de las dos cuentas, por día.
  const flowDays = cash && breakdown ? flows.days.map((d) => ({ ...d, rows: d.rows.filter((r) => passes(r, moves)) })).filter((d) => d.rows.length > 0) : null;
  const flowCard = breakdown && <FlowCard breakdown={breakdown} category={moves.category} onCategory={(category) => setMoves({ ...moves, category })} />;
  const flowList = flowDays && (flowDays.length === 0
    ? <Empty pose="notebook" title="Sin movimientos" text="Ningún movimiento coincide con el filtro." />
    : flowDays.map((d) => <DayCard key={d.day} day={d.day} today={today}>{d.rows.map((r) => <StatementLine key={r.id} row={r} account={null} />)}</DayCard>));
  const pick = (next: "bank" | "cash") => { setAccount(next); setMoves(ALL); };

  let body: ReactNode;
  if (cash && account === "cash") {
    const days = cash.statement.days;
    body = (
      <>
        <MonthlyTotals income={cash.income} expense={cash.expense} start={cash.monthStart} end={cash.monthEnd} current={current} />
        <MoveChips moves={moves} onMoves={setMoves} groups={false} />
        {flowCard}
        {flowList ?? (days.length === 0
          ? <Empty pose="notebook" title="Sin movimientos en efectivo" text="Al anotar un gasto o un ingreso, elige «Efectivo»." />
          : days.map((d) => <DayCard key={d.day} day={d.day} today={today} right={d.closing !== null ? `Quedó ${money(d.closing)}` : null}>{d.rows.map((r) => <StatementLine key={r.id} row={r} account="cash" />)}</DayCard>))}
      </>
    );
  } else if (whole) {
    // Con grupos vinculados: el estado de cuenta de TODA la cuenta del banco.
    const keep = (item: MobileMovementItem) => moves.filter === "groups" ? item.type === "group" : item.type === "personal" ? passes(item, moves) : moves.filter === "all";
    const days = whole.days.map((d) => ({ ...d, items: d.items.filter(keep) })).filter((d) => d.items.length > 0);
    body = (
      <>
        <MonthlyTotals income={whole.income} expense={whole.expense} start={whole.monthStart} end={whole.monthEnd} current={current}>
          <p className={muted}>Incluye grupos y SOMA. Los registros de grupo se corrigen en su origen.</p>
          {whole.somaFines > 0 && <p className={muted}>Multas a SOMA · {money(whole.somaFines)} sin cambio de saldo</p>}
        </MonthlyTotals>
        {whole.interest && moves.filter === "all" && <InterestLine interest={whole.interest} />}
        <MoveChips moves={moves} onMoves={setMoves} groups />
        {flowCard}
        {flowList ?? (days.length === 0
          ? <Empty pose="notebook" title="Sin movimientos" text={whole.days.length ? "Ningún movimiento coincide con el filtro." : "Este mes no tiene movimientos."} />
          : days.map((d) => <DayCard key={d.day} day={d.day} today={today} right={`Saldo ${money(d.closing)}`}><ul className="divide-y divide-[#EEEBE2]">{d.items.map((item) => <MovementLine key={item.id} item={item} />)}</ul></DayCard>))}
      </>
    );
  } else {
    const days = own.days.map((d) => ({ ...d, rows: d.rows.filter((r) => passes(r, moves)) })).filter((d) => d.rows.length > 0);
    body = (
      <>
        <MonthlyTotals income={Number(data.summary.income)} expense={Number(data.summary.expense)} current={current} />
        <MoveChips moves={moves} onMoves={setMoves} groups={false} />
        {flowCard}
        {own.interest && moves.filter === "all" && <InterestLine interest={own.interest} />}
        {flowList ?? (days.length === 0
          ? <Empty pose="notebook" title="Sin movimientos" text={own.days.length ? "Ningún movimiento coincide con el filtro." : current ? "Usa los botones Gasto e Ingreso para anotar lo que pasa con tu dinero." : "Este mes no tiene movimientos."} />
          : days.map((d) => <DayCard key={d.day} day={d.day} today={today} right={d.closing !== null ? `Saldo ${money(d.closing)}` : null}>{d.rows.map((r) => <StatementLine key={r.id} row={r} account="bank" />)}</DayCard>))}
      </>
    );
  }

  return (
    <div className="space-y-3.5">
      {cash && (
        <div role="tablist" aria-label="Cuenta" className="flex gap-2.5">
          {([
            { id: "bank" as const, label: data.outlook ? "Total en banco" : "Banco personal", icon: Landmark, value: data.outlook?.bank ?? cash.bank },
            { id: "cash" as const, label: "Efectivo", icon: Banknote, value: cash.cash },
          ]).map((o) => {
            const on = account === o.id;
            return (
              <button key={o.id} type="button" role="tab" aria-selected={on} onClick={() => pick(o.id)}
                className={`press min-h-16 min-w-0 flex-1 rounded-[20px] border px-3.5 py-2.5 text-left ${on ? "border-[#1E4D2B] bg-[#1E4D2B]" : "border-[#13251A]/10 bg-white"}`}>
                <span className={`flex items-center gap-1.5 text-sm font-bold ${on ? "text-[#C9A24A]" : "text-[#4B5A50]"}`}><o.icon className="h-[15px] w-[15px]" aria-hidden />{o.label}</span>
                <span className={`block font-display text-[19px] font-extrabold tabular-nums ${on ? "text-white" : "text-[#13251A]"}`}>{money(o.value)}</span>
              </button>
            );
          })}
        </div>
      )}
      <MonthNav month={month} current={current} onMonth={onMonth} />
      {body}
    </div>
  );
}

// ------------------------------------------------------------------ planificar

type Section = "month" | "agenda" | "goals";

/** Planificar como en la app: Proyección (mes a mes), Agenda (lo que viene) y Metas. */
export function MemberPlanner({ data, actions, goals }: { data: Dashboard; actions: PageActions; goals: boolean }) {
  const months = data.outlook?.months ?? [];
  const [section, setSection] = useState<Section>(goals ? "goals" : months.length ? "month" : "agenda");
  const pick = (next: Section) => { setSection(next); actions.goTo(next === "goals" ? "goals" : "planning"); };
  return (
    <div className="space-y-3.5">
      <Segmented<Section> label="Planificar" value={section} onChange={pick}
        options={[{ value: "month", label: "Proyección" }, { value: "agenda", label: "Agenda" }, { value: "goals", label: "Metas" }]} />
      {section === "goals" ? <Goals data={data} actions={actions} /> : section === "agenda" ? <Agenda data={data} actions={actions} /> : <Projection data={data} actions={actions} onAgenda={() => pick("agenda")} />}
    </div>
  );
}

function Projection({ data, actions, onAgenda }: { data: Dashboard; actions: PageActions; onAgenda: () => void }) {
  const today = ecuadorToday();
  const months = data.outlook?.months ?? [];
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState("");
  const m = months[index];
  if (!m) return <Empty title="Proyección no disponible" text="Vuelve a cargar la página para verla." />;
  const arrow = "press flex h-[46px] w-[46px] items-center justify-center rounded-full bg-white text-[#13251A] disabled:opacity-30";
  return (
    <>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Mes anterior" disabled={!index} onClick={() => setIndex(index - 1)} className={arrow}><ChevronLeft className="h-[22px] w-[22px]" aria-hidden /></button>
        <p className="font-display text-xl font-extrabold">{monthTitle(m.month)}</p>
        <button type="button" aria-label="Mes siguiente" disabled={index >= months.length - 1} onClick={() => setIndex(index + 1)} className={arrow}><ChevronRight className="h-[22px] w-[22px]" aria-hidden /></button>
      </div>
      <section className="rounded-[22px] bg-[#1E4D2B] p-[18px] text-white">
        <p className="text-sm text-white/85">Libre personal al cierre</p>
        <p aria-live="polite" className={`font-display text-[34px] font-extrabold tabular-nums ${m.free < 0 ? "text-[#FFC1B7]" : "text-white"}`}>{money(m.free)}</p>
        <dl className="mt-1 space-y-1.5 text-sm text-white/85">
          {([["Mi parte en banco", money(m.ownBank)], ...(data.summary.cash_enabled ? [["Efectivo", money(data.summary.cash_balance ?? 0)]] : []), ["Deudas pendientes", `−${money(m.reservedDebt ?? 0)}`], ["Reservado para metas", `−${money(m.reserved)}`]] as [string, string][]).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="tabular-nums">{value}</dd></div>
          ))}
          <div className="flex justify-between gap-3 border-t border-white/25 pt-2.5"><dt>Banco con grupos y SOMA</dt><dd className="font-extrabold tabular-nums text-[#C9A24A]">{money(m.bank)}</dd></div>
        </dl>
      </section>
      <div className="flex gap-2.5">
        <ActionButton icon={<ArrowUp className="h-[19px] w-[19px]" aria-hidden />} label="Planear gasto" onClick={() => actions.newPlan("expense", m.month)} />
        <ActionButton icon={<ArrowDown className="h-[19px] w-[19px]" aria-hidden />} label="Planear ingreso" onClick={() => actions.newPlan("income", m.month)} />
      </div>
      <Card>
        <p className="font-bold">Mi banco · desde {money(m.opening)}</p>
        {m.movements.some((v) => v.balance < 0) && <p className="mt-1 text-sm font-semibold text-[#B42318]">Tu parte en banco queda en negativo durante el mes. Revisa las fechas de pago.</p>}
        <div className="mt-1 flex justify-between gap-3 font-semibold">
          <span style={{ color: COLOR.income }}>Entra {money(m.income)}</span>
          <span style={{ color: COLOR.expense }}>Sale {money(m.expense)}</span>
        </div>
        <div className="mt-1">
          {m.movements.map((v, i) => <Line key={i} title={v.description} subtitle={`${longDay(v.date, today)} · saldo ${money(v.balance)}`} value={`${v.amount < 0 ? "−" : "+"}${money(Math.abs(v.amount))}`} color={v.amount < 0 ? COLOR.expense : COLOR.income} />)}
          {m.savings.map((v, i) => <Line key={`s${i}`} title={v.name} subtitle="Reserva sugerida para este mes" value={money(v.amount)} color="#C9A24A" />)}
        </div>
        <button type="button" onClick={onAgenda} className="press mt-2 min-h-11 w-full rounded-[14px] bg-[#F1EFE7] text-[15px] font-bold text-[#1E4D2B]">Confirmar o revisar pendientes</button>
      </Card>
      {data.linked_groups.length > 0 && (
        <Card>
          <p className="font-bold">Cobros previstos de grupos</p>
          {m.groups.map((g) => (
            <div key={g.id}>
              <button type="button" aria-expanded={expanded === g.id} onClick={() => setExpanded(expanded === g.id ? "" : g.id)} className="block w-full text-left">
                <Line title={g.name} subtitle={expanded === g.id ? "Ocultar desglose ⌃" : "Ver desglose ⌄"} color="#467FA3" value={`+${money(g.amount)}`} />
              </button>
              {expanded === g.id && g.details.map((v) => (
                <div key={v.concept} className="flex justify-between p-2"><span className={muted}>{CONCEPT_LABEL[v.concept] ?? v.concept}</span><span className="font-bold tabular-nums">{money(v.amount)}</span></div>
              ))}
            </div>
          ))}
          <p className={`mt-1 ${muted}`}>{!m.groups.length ? "Sin cobros próximos registrados. " : ""}Solo cargos pendientes desde hoy. Sin multas futuras, atrasos ni salidas de caja. No se suman a tu dinero libre.</p>
        </Card>
      )}
      <p className={muted}>Estimación con los planes pendientes y el efectivo actual. Las metas con fecha reservan su aporte sugerido. No mueve dinero ni anticipa intereses.</p>
    </>
  );
}

type Upcoming = { key: string; date: string; kind: "income" | "expense"; description: string; amount: number; repeats: boolean; plan?: Plan; obligation?: Obligation };

function Agenda({ data, actions }: { data: Dashboard; actions: PageActions }) {
  const today = ecuadorToday();
  const items: Upcoming[] = [
    ...data.obligations.map((o) => ({ key: `o${o.id}`, date: dateOnly(o.due_on), kind: o.kind, description: o.description, amount: Number(o.amount), repeats: o.frequency !== "one_time", obligation: o })),
    ...(data.plans ?? []).filter((p) => p.status === "planned").map((p) => ({ key: `p${p.id}`, date: dateOnly(p.planned_on), kind: p.kind, description: p.description, amount: Number(p.amount), repeats: false, plan: p })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return (
    <>
      <div className="flex gap-2.5">
        <ActionButton icon={<ArrowUp className="h-[19px] w-[19px]" aria-hidden />} label="Por pagar" onClick={() => actions.newPlan("expense")} />
        <ActionButton icon={<ArrowDown className="h-[19px] w-[19px]" aria-hidden />} label="Por recibir" onClick={() => actions.newPlan("income")} />
      </div>
      {items.length === 0 ? (
        <Empty pose="calendar" title="Nada planificado" text="Anota lo que vas a pagar o recibir (arriendo, matrícula, sueldo) y revisa las fechas de tu agenda." />
      ) : items.map((item) => {
        const late = item.date < today;
        const income = item.kind === "income";
        return (
          <Card key={item.key} className={late ? "ring-[1.5px] ring-[#F2C4BC]" : ""}>
            <div className="flex items-start gap-3">
              <span className="w-1.5 self-stretch rounded-full" style={{ backgroundColor: income ? COLOR.receivable : COLOR.payable, minHeight: 36 }} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{item.description}</p>
                <p className={late ? "text-sm font-bold text-[#B42318]" : muted}>{late ? "Atrasado · " : ""}{income ? "Llega" : "Pagas"} el {longDay(item.date, today)}{item.repeats ? " · se repite" : ""}</p>
              </div>
              <p className="shrink-0 font-bold tabular-nums" style={{ color: income ? COLOR.income : "#13251A" }}>{income ? "+" : ""}{money(item.amount)}</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {item.obligation ? (
                <>
                  <SmallButton primary label={income ? "Ya lo recibí" : "Ya pagué"} onClick={() => actions.confirmObligation(item.obligation!)} />
                  <SmallButton label="Más tarde" onClick={() => actions.postponeObligation(item.obligation!)} />
                  <SmallButton danger label={item.repeats ? "Detener serie" : "Quitar"} onClick={() => actions.deleteObligation(item.obligation!)} />
                </>
              ) : (
                <>
                  <SmallButton primary label={income ? "Ya lo recibí" : "Ya pagué"} onClick={() => actions.completePlan(item.plan!)} />
                  <SmallButton label="Editar" onClick={() => actions.editPlan(item.plan!)} />
                  <SmallButton danger label="Cancelar" onClick={() => actions.cancelPlan(item.plan!)} />
                </>
              )}
            </div>
          </Card>
        );
      })}
    </>
  );
}

function Goals({ data, actions }: { data: Dashboard; actions: PageActions }) {
  const block = data.goals;
  if (!block) return <Empty title="Metas no disponibles" text="Intenta más tarde." />;
  return (
    <>
      <Card>
        <div className="flex gap-3">
          <div className="min-w-0 flex-1"><p className={muted}>Apartado para metas</p><p className="font-display text-[22px] font-extrabold tabular-nums text-[#8A6A1F]">{money(block.totalSaved)}</p></div>
          <div className="min-w-0 flex-1"><p className={muted}>Libre para usar</p><p className="font-display text-[22px] font-extrabold tabular-nums text-[#1E4D2B]">{money(Math.max(block.free, 0))}</p></div>
        </div>
        {!!block.reservedDebt && <p className={muted}>Reservado para deudas · {money(block.reservedDebt)}</p>}
        {block.shortfall > 0 && <p className="mt-2 text-sm font-semibold text-[#B42318]">Tu saldo bajó de lo apartado: faltan {money(block.shortfall)} para cubrir tus metas y deudas.</p>}
      </Card>
      <ActionButton icon={<Flag className="h-[19px] w-[19px]" aria-hidden />} label="Nueva meta" onClick={actions.newGoal} />
      {block.goals.length === 0
        ? <Empty pose="saving" title="Sin metas todavía" text="Aparta dinero para algo (Navidad, útiles, emergencias) sin sacarlo de tu cuenta." />
        : block.goals.map((goal) => <GoalCard key={goal.id} goal={goal} actions={actions} />)}
    </>
  );
}

function GoalCard({ goal, actions }: { goal: Goal; actions: PageActions }) {
  const p = goal.plan;
  const pct = Math.round(p.progress * 100);
  return (
    <Card>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold">{goal.name}</p>
          <p className={muted}>{p.achieved ? "¡Meta cumplida!" : `Te faltan ${money(p.remaining)}`}{goal.target_on ? ` · para el ${longDay(dateOnly(goal.target_on), ecuadorToday())}` : ""}</p>
        </div>
        <p className="shrink-0 font-bold tabular-nums text-[#8A6A1F]">{pct} %</p>
      </div>
      <div className="mt-2.5 h-2.5 rounded-full bg-[#EFE7D1]"><div className="h-2.5 rounded-full bg-[#C9A24A]" style={{ width: `${Math.min(pct, 100)}%` }} /></div>
      <p className="mt-2 text-[15px]">{money(p.saved)} de {money(goal.target_amount)}{!p.achieved && p.perMonth ? ` · aparta ${money(p.perMonth)} al mes` : ""}</p>
      {p.late && <p className="mt-1 text-sm font-semibold text-[#B42318]">La fecha ya pasó: puedes cambiarla en Editar.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!p.achieved && <SmallButton primary label="Apartar" onClick={() => actions.moveGoal(goal, "deposit")} />}
        {p.saved > 0 && <SmallButton label="Sacar" onClick={() => actions.moveGoal(goal, "withdrawal")} />}
        <SmallButton label="Editar" onClick={() => actions.editGoal(goal)} />
        <SmallButton danger label="Archivar" onClick={() => actions.archiveGoal(goal)} />
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ me deben
export function MemberReceivables({ data, actions }: { data: Dashboard; actions: PageActions }) {
  const active = data.loans.filter((loan) => Number(loan.outstanding_amount) > 0);
  return (
    <div className="space-y-3.5">
      <ActionButton icon={<HandCoins className="h-[19px] w-[19px]" aria-hidden />} label="Le presté a alguien" onClick={actions.newLoan} />
      {active.length === 0
        ? <Empty title="Nadie te debe" text="Si le prestas dinero a alguien, anótalo aquí y registra cada abono." />
        : active.map((loan) => <LoanCard key={loan.id} loan={loan} actions={actions} />)}
    </div>
  );
}

function LoanCard({ loan, actions }: { loan: PersonalLoan; actions: PageActions }) {
  const today = ecuadorToday();
  return (
    <Card className={loan.reminder_due ? "ring-[1.5px] ring-[#D9C9F2]" : ""}>
      <div className="flex items-start gap-3">
        <span className="w-1.5 self-stretch rounded-full" style={{ backgroundColor: COLOR.receivable, minHeight: 36 }} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{loan.borrower_name}</p>
          <p className={muted}>Le prestaste {money(loan.original_amount)} el {longDay(dateOnly(loan.lent_on), today)}{loan.description ? ` · ${loan.description}` : ""}</p>
          {loan.reminder_due && <p className="text-sm font-bold" style={{ color: COLOR.receivable }}>Ya es momento de cobrar</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className={muted}>Te debe</p>
          <p className="font-bold tabular-nums" style={{ color: COLOR.receivable }}>{money(loan.outstanding_amount)}</p>
        </div>
      </div>
      {loan.payments.length > 0 && <p className={`mt-2 ${muted}`}>{plural(loan.payments.length, "abono", "abonos")} · el último el {longDay(dateOnly(loan.payments[0].paid_on), today)}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <SmallButton primary label="Me devolvió" onClick={() => actions.loanPayment(loan)} />
        <SmallButton label="Recordar después" onClick={() => actions.postponeLoan(loan)} />
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ interés
function MiniFigure({ label, value, tinted }: { label: string; value: number; tinted?: boolean }) {
  return (
    <div className={`min-w-0 flex-1 rounded-[18px] p-3 ${tinted ? "bg-[#E6F2EF]" : "bg-white"}`}>
      <p className={muted}>{label}</p>
      <p className="font-display text-lg font-extrabold tabular-nums" style={{ color: COLOR.interest }}>+{money(value)}</p>
    </div>
  );
}

export function MemberInterest({ data, userId, onChanged }: { data: Dashboard; userId: string; onChanged: () => Promise<void> | void }) {
  const today = ecuadorToday();
  const interest = useMemo(() => buildMobilePersonalOverview(data, today).interest, [data, today]);
  const [settings, setSettings] = useState(false);
  return (
    <div className="space-y-3.5">
      {!interest ? <Empty title="Interés no disponible" text="No pudimos leer el interés del banco. Vuelve a cargar la página." /> : (
        <>
          <Card className="!bg-[#E6F2EF]">
            <Eyebrow>{interest.enabled ? "Próximo interés" : "Interés diario"}</Eyebrow>
            {interest.enabled && interest.next ? (
              <>
                <p className="font-display text-[34px] font-extrabold tabular-nums" style={{ color: COLOR.interest }}>+{money(interest.next.amount)}</p>
                <p className="text-[15px]">Llega el {longDay(interest.next.on, today)} y cubre {plural(interest.next.days, "día", "días")}, sobre {money(interest.next.base)}.</p>
              </>
            ) : <p className="mt-1 text-[15px]">{interest.enabled ? "Todavía no hay un próximo interés calculado." : "Aún no está activado. Actívalo en «Ajustes del interés», más abajo."}</p>}
            <p className={`mt-1 ${muted}`}>{interest.rateLabel}</p>
          </Card>
          <div className="flex gap-2.5">
            <MiniFigure label="Este mes" value={interest.monthTotal} />
            <MiniFigure label="Este año" value={interest.yearTotal} />
            <MiniFigure label="Desde el inicio" value={interest.lifetimeTotal} />
          </div>
          {interest.bars.length > 1 && (
            <Card>
              <Eyebrow>Últimos días</Eyebrow>
              <div className="mt-2 flex h-28 items-stretch gap-1">
                {interest.bars.map((bar) => (
                  <div key={bar.on} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex w-[70%] flex-1 flex-col justify-end"><div className="rounded" style={{ height: `${Math.max(bar.height * 100, 4)}%`, backgroundColor: COLOR.interest }} /></div>
                    <span className="text-xs text-[#4B5A50]">{bar.on.slice(8, 10)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {interest.months.length === 0 ? <Empty title="Sin interés todavía" text="Cuando el banco acredite el interés diario, aparece aquí día por día." /> : interest.months.map((month) => (
            <Card key={month.month}>
              <div className="flex justify-between gap-3"><p className="font-extrabold">{monthTitle(month.month)}</p><p className="font-bold tabular-nums" style={{ color: COLOR.interest }}>+{money(month.total)}</p></div>
              <ul className="mt-1">
                {month.days.map((day) => (
                  <li key={day.on} className="flex justify-between gap-3 py-1">
                    <div className="min-w-0"><p className="text-[15px]">{longDay(day.on, today)}</p><p className={muted}>{plural(day.days, "día", "días")} sobre {money(day.base)}{day.estimated ? " · estimado" : ""}</p></div>
                    <p className="shrink-0 font-bold tabular-nums" style={{ color: COLOR.interest }}>+{money(day.amount)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </>
      )}
      {/* La app manda a la web para esto; en la web del celular queda a mano, plegado. */}
      <button type="button" aria-expanded={settings} onClick={() => setSettings(!settings)} className="press flex min-h-12 w-full items-center justify-between rounded-[18px] bg-white px-4 font-bold text-[#1E4D2B]">
        Ajustes del interés y conciliación
        {settings ? <ChevronUp className="h-5 w-5" aria-hidden /> : <ChevronDown className="h-5 w-5" aria-hidden />}
      </button>
      {settings && <InterestPanel userId={userId} data={data} onChanged={onChanged} canEditHolidays={false} />}
    </div>
  );
}

// ------------------------------------------------------------------ Fondos de SOMA
export function MemberSomaFund({ data }: { data: Dashboard }) {
  const today = ecuadorToday();
  const view = buildMobileSomaFund(data);
  if (view.count === 0) return <Empty title="Todavía no hay Fondos de SOMA" text="Cuando un grupo que administras manda sus multas al Fondo SOMA, cada multa cobrada aparece aquí." />;
  return (
    <div className="space-y-3.5">
      <Hero>
        <Eyebrow className="!text-[#C9A24A]">Fondos de SOMA</Eyebrow>
        <BigMoney value={view.total} className="mt-1.5 block text-[40px]" />
        <p className="mt-1.5 text-sm text-white/85">{plural(view.count, "multa cobrada", "multas cobradas")}{view.withSavings > 0 ? ` · ${money(view.withSavings)} pagados con ahorro` : ""}</p>
      </Hero>
      {view.byGroup.length > 1 && (
        <Card>
          <Eyebrow>Por grupo</Eyebrow>
          <ul className="mt-1.5 space-y-1">{view.byGroup.map((g) => <li key={g.label} className="flex justify-between gap-3"><span className="min-w-0">{g.label}</span><span className="shrink-0 font-bold tabular-nums">{money(g.amount)}</span></li>)}</ul>
        </Card>
      )}
      <Card>
        <Eyebrow>Por tipo de multa</Eyebrow>
        <ul className="mt-1.5 space-y-2.5">
          {view.byConcept.map((c) => (
            <li key={c.label}>
              <div className="flex justify-between gap-3"><span className="min-w-0">{c.label}</span><span className="shrink-0 font-extrabold tabular-nums">{money(c.amount)}</span></div>
              <div className="mt-1 h-2 rounded-full bg-[#E9F1EB]"><div className="h-2 rounded-full bg-[#3E8E5A]" style={{ width: `${Math.max(c.width * 100, 2)}%` }} /></div>
            </li>
          ))}
        </ul>
      </Card>
      {view.months.map((month) => (
        <Card key={month.month}>
          <div className="flex justify-between gap-3"><p className="font-extrabold">{monthTitle(month.month)}</p><p className="font-bold tabular-nums text-[#1E4D2B]">+{money(month.total)}</p></div>
          <ul className="mt-1">
            {month.rows.map((row) => (
              <li key={row.id} className="flex items-center gap-3 py-1.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E4D2B]/10 text-[#1E4D2B]"><Building2 className="h-[18px] w-[18px]" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{row.concept}</p>
                  <p className={muted}>{row.member ? `${row.member} · ` : ""}{row.group} · {longDay(row.day, today)}{row.viaSavings ? " · con ahorro" : ""}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-extrabold tabular-nums text-[#1E4D2B]">+{money(row.amount)}</p>
                  <p className={muted}>Saldo {money(row.balanceAfter)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

