"use client";

import { useState } from "react";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, BellRing, CalendarRange, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, PiggyBank, Repeat, Trash2, X } from "lucide-react";
import { ecuadorToday, fmtBalance, formatDate, formatDayShort, FREQUENCY_LABEL, monthLabel } from "./format";
import { GoalsPanel } from "./GoalsPanel";
import { agendaMonths, CONCEPT_LABEL, outlookBars, outlookStatus, type AgendaItem } from "./planner";
import { Badge, btnPrimary, btnSecondary, btnTiny, Empty, Panel, Segmented } from "./ui";
import type { Dashboard, ForecastMonth, PageActions, Plan } from "./types";

// «Planificar» de la PC con la lógica de la app (mobile/src/member/MemberFinance.tsx `Planner`):
// Proyección (mes a mes, con lo que apartan las metas), Agenda (pagos, ingresos y planes en una sola
// lista) y Metas. La proyección llega calculada del servidor (`outlook.months`); aquí solo se dibuja.

type Section = "month" | "agenda" | "goals";

const shortMonth = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString("es-EC", { month: "short" }).replace(/\./g, "");
const capital = (text: string) => text.charAt(0).toLocaleUpperCase("es-EC") + text.slice(1);
/** «abril de 2027», para usar dentro de una frase. */
const inSentence = (month: string) => monthLabel(month).toLocaleLowerCase("es-EC");

export function PlanningPanel({ data, actions, goals }: { data: Dashboard; actions: PageActions; goals: boolean }) {
  const months = data.outlook?.months ?? [];
  const pending = agendaMonths(data.obligations, data.plans, ecuadorToday()).reduce((n, m) => n + m.items.length, 0);
  const [section, setSection] = useState<Section>(goals ? "goals" : months.length ? "month" : "agenda");
  const pick = (next: Section) => {
    setSection(next);
    actions.goTo(next === "goals" ? "goals" : "planning");
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#13251A]">Planificar</h2>
          <p className="mt-1 text-sm text-slate-500">Lo que viene, mes a mes, y para qué estás ahorrando. Nada de esto mueve tu saldo hasta que lo marques como cumplido.</p>
        </div>
        <Segmented<Section> label="Planificar" value={section} onChange={pick} options={[
          { value: "month", label: "Proyección" },
          { value: "agenda", label: pending ? `Agenda (${pending})` : "Agenda" },
          { value: "goals", label: data.goals?.goals.length ? `Metas (${data.goals.goals.length})` : "Metas" },
        ]} />
      </div>
      {section === "goals" ? <GoalsPanel data={data} actions={actions} /> : section === "agenda" ? <Agenda data={data} actions={actions} /> : <Projection data={data} actions={actions} onAgenda={() => pick("agenda")} />}
    </div>
  );
}

// ------------------------------------------------------------------------------ proyección
function Projection({ data, actions, onAgenda }: { data: Dashboard; actions: PageActions; onAgenda: () => void }) {
  const months = data.outlook?.months ?? [];
  const [index, setIndex] = useState(0);
  const m = months[index];
  if (!m) {
    return (
      <Panel>
        <Empty icon={<CalendarRange className="h-6 w-6" />} title="Proyección no disponible" text="Vuelve a cargar la página para verla." />
      </Panel>
    );
  }
  const status = outlookStatus(months);
  const arrow = "flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#13251A] ring-1 ring-slate-900/[0.08] transition hover:bg-slate-50 disabled:opacity-30";
  return (
    <>
      {status && <StatusBanner status={status} onMonth={(month) => setIndex(Math.max(0, months.findIndex((x) => x.month === month)))} />}
      <FreeChart months={months} index={index} onPick={setIndex} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Mes anterior" disabled={!index} onClick={() => setIndex(index - 1)} className={arrow}><ChevronLeft className="h-5 w-5" aria-hidden /></button>
            <p className="font-display text-xl font-semibold text-[#13251A]">{capital(monthLabel(m.month))}</p>
            <button type="button" aria-label="Mes siguiente" disabled={index >= months.length - 1} onClick={() => setIndex(index + 1)} className={arrow}><ChevronRight className="h-5 w-5" aria-hidden /></button>
          </div>
          <MonthHero data={data} m={m} />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => actions.newPlan("expense", m.month)} className={btnSecondary}><ArrowUpRight className="h-4 w-4" aria-hidden /> Planear gasto</button>
            <button type="button" onClick={() => actions.newPlan("income", m.month)} className={btnSecondary}><ArrowDownLeft className="h-4 w-4" aria-hidden /> Planear ingreso</button>
          </div>
          <p className="text-xs text-slate-500">Estimación con los planes pendientes y el efectivo de hoy. Las metas con fecha apartan su aporte sugerido cada mes. No mueve dinero ni anticipa intereses.</p>
        </div>
        <div className="space-y-4">
          <MonthBank m={m} onAgenda={onAgenda} />
          {data.linked_groups.length > 0 && <GroupCollections m={m} />}
        </div>
      </div>
    </>
  );
}

function StatusBanner({ status, onMonth }: { status: NonNullable<ReturnType<typeof outlookStatus>>; onMonth: (month: string) => void }) {
  const see = <button type="button" onClick={() => onMonth(status.month)} className="font-semibold underline underline-offset-2">Ver {inSentence(status.month)}</button>;
  if (status.kind === "short") {
    return (
      <div role="status" className="flex gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-600/15 sm:p-5">
        <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
        <div className="text-sm text-rose-800">
          <p className="font-semibold text-rose-900">No alcanza: el {formatDayShort(status.date)} tu parte en banco quedaría en {fmtBalance(status.balance)}.</p>
          <p className="mt-1">Pasa con «{status.description}». Consigue ese dinero antes o mueve algún gasto a una fecha posterior a un ingreso. {see}</p>
        </div>
      </div>
    );
  }
  if (status.kind === "reserved") {
    return (
      <div role="status" className="flex gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-600/15 sm:p-5">
        <PiggyBank aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="text-sm text-amber-900">
          <p className="font-semibold">Tus pagos alcanzan, pero no para todo lo que apartan tus metas.</p>
          <p className="mt-1">En {inSentence(status.month)} tu dinero libre quedaría en {fmtBalance(status.free)}. Ajusta el monto o la fecha de alguna meta. {see}</p>
        </div>
      </div>
    );
  }
  return (
    <div role="status" className="flex gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-600/15 sm:p-5">
      <CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
      <div className="text-sm text-emerald-800">
        <p className="font-semibold text-emerald-900">Todo lo planificado alcanza, metas incluidas.</p>
        <p className="mt-1">Lo menos que te quedará libre es <strong className="tabular-nums">{fmtBalance(status.free)}</strong>, en {inSentence(status.month)}.</p>
      </div>
    </div>
  );
}

/** El dinero libre al cierre de cada mes: la visualización de la proyección. Cada barra elige su mes. */
function FreeChart({ months, index, onPick }: { months: ForecastMonth[]; index: number; onPick: (index: number) => void }) {
  const { split, bars } = outlookBars(months);
  const height = 180;
  const top = Math.round(height * split);
  return (
    <Panel title="Tu dinero libre, mes a mes" description="Lo que te quedaría al cierre de cada mes, descontando metas y deudas pendientes. Elige un mes para ver su detalle.">
      <div role="group" aria-label="Dinero libre al cierre de cada mes" className="flex items-stretch gap-1.5">
        {bars.map((bar, i) => {
          const on = i === index;
          const fill = bar.negative ? (on ? "bg-[#C2412D]" : "bg-[#C2412D]/35 group-hover:bg-[#C2412D]/55") : on ? "bg-[#1E4D2B]" : "bg-[#1E4D2B]/25 group-hover:bg-[#1E4D2B]/45";
          return (
            <button key={bar.month} type="button" onClick={() => onPick(i)} aria-pressed={on}
              aria-label={`${monthLabel(bar.month)}: ${fmtBalance(bar.free)} libres`}
              className={`group flex min-w-0 flex-1 flex-col items-center rounded-xl px-0.5 pb-1.5 pt-2 transition ${on ? "bg-[#F6F5F0]" : "hover:bg-slate-50"}`}>
              <span className={`mb-1 w-full truncate text-center text-xs tabular-nums ${on ? "font-bold text-[#13251A]" : "text-slate-500"}`}>{fmtBalance(bar.free)}</span>
              <span className="flex w-full flex-col items-center" style={{ height }} aria-hidden>
                <span className="flex w-full items-end justify-center" style={{ height: top }}>
                  {!bar.negative && <span className={`w-3/5 max-w-10 rounded-t-lg transition-colors ${fill}`} style={{ height: Math.max(bar.size * top, bar.free > 0 ? 3 : 0) }} />}
                </span>
                <span className="h-px w-full bg-slate-300" />
                <span className="flex w-full items-start justify-center" style={{ height: height - top }}>
                  {bar.negative && <span className={`w-3/5 max-w-10 rounded-b-lg transition-colors ${fill}`} style={{ height: Math.max(bar.size * (height - top), 3) }} />}
                </span>
              </span>
              <span className={`mt-1.5 text-xs capitalize ${on ? "font-bold text-[#1E4D2B]" : "text-slate-500"}`}>{shortMonth(bar.month)}</span>
            </button>
          );
        })}
      </div>
    </Panel>
  );
}

function MonthHero({ data, m }: { data: Dashboard; m: ForecastMonth }) {
  const rows: [string, string][] = [
    ["Mi parte en banco", fmtBalance(m.ownBank)],
    ...(data.summary.cash_enabled ? [["Efectivo", fmtBalance(data.summary.cash_balance ?? 0)] as [string, string]] : []),
    ["Deudas pendientes", `−${fmtBalance(m.reservedDebt ?? 0)}`],
    ["Reservado para metas", `−${fmtBalance(m.reserved)}`],
  ];
  return (
    <section className="rounded-[26px] bg-[#1E4D2B] p-6 text-white shadow-[0_18px_40px_-24px_rgba(16,48,27,0.7)]">
      <p className="text-sm text-white/80">Libre personal al cierre</p>
      <p aria-live="polite" className={`mt-1 font-display text-4xl font-extrabold tabular-nums tracking-tight ${m.free < 0 ? "text-[#FFC1B7]" : "text-white"}`}>{fmtBalance(m.free)}</p>
      <dl className="mt-4 space-y-2 text-sm text-white/85">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="tabular-nums">{value}</dd></div>
        ))}
        <div className="flex justify-between gap-3 border-t border-white/20 pt-3"><dt>Banco con grupos y SOMA</dt><dd className="font-bold tabular-nums text-[#C9A24A]">{fmtBalance(m.bank)}</dd></div>
      </dl>
    </section>
  );
}

function MonthBank({ m, onAgenda }: { m: ForecastMonth; onAgenda: () => void }) {
  const negative = m.movements.some((v) => v.balance < 0);
  const empty = !m.movements.length && !m.savings.length;
  return (
    <Panel
      title={`Mi banco · desde ${fmtBalance(m.opening)}`}
      description={<span className="flex gap-4"><span className="font-semibold text-emerald-700">Entra {fmtBalance(m.income)}</span><span className="font-semibold text-rose-700">Sale {fmtBalance(m.expense)}</span></span>}
      action={<button type="button" onClick={onAgenda} className={btnSecondary}>Confirmar o revisar pendientes</button>}
      flush
    >
      {negative && <p className="flex items-center gap-2 bg-rose-50 px-5 py-3 text-sm font-semibold text-rose-800 sm:px-6"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />Tu parte en banco queda en negativo durante el mes. Revisa las fechas de pago.</p>}
      {empty ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">Nada planificado para este mes.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {m.movements.map((v, i) => (
            <li key={`m${i}`} className="flex items-center gap-3 px-5 py-3 sm:px-6">
              <span className={`w-1.5 self-stretch rounded-full ${v.amount < 0 ? "bg-[#C2412D]" : "bg-[#2E7D4F]"}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{v.description}</p>
                <p className={`text-xs ${v.balance < 0 ? "font-semibold text-rose-700" : "text-slate-500"}`}>{formatDayShort(v.date)} · queda {fmtBalance(v.balance)}</p>
              </div>
              <p className={`text-sm font-semibold tabular-nums ${v.amount < 0 ? "text-rose-700" : "text-emerald-700"}`}>{v.amount < 0 ? "−" : "+"}{fmtBalance(Math.abs(v.amount))}</p>
            </li>
          ))}
          {m.savings.map((v, i) => (
            <li key={`s${i}`} className="flex items-center gap-3 px-5 py-3 sm:px-6">
              <span className="w-1.5 self-stretch rounded-full bg-[#C9A24A]" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{v.name}</p>
                <p className="text-xs text-slate-500">Reserva sugerida para este mes</p>
              </div>
              <p className="text-sm font-semibold tabular-nums text-[#8A6A1F]">{fmtBalance(v.amount)}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function GroupCollections({ m }: { m: ForecastMonth }) {
  const [open, setOpen] = useState("");
  return (
    <Panel title="Cobros previstos de grupos" description="Solo cargos pendientes desde hoy. Sin multas futuras, atrasos ni salidas de caja. No se suman a tu dinero libre." flush>
      {m.groups.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-slate-500 sm:px-6">Sin cobros previstos este mes.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {m.groups.map((g) => (
            <li key={g.id}>
              <button type="button" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? "" : g.id)} className="flex min-h-11 w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50 sm:px-6">
                <span className="w-1.5 self-stretch rounded-full bg-[#467FA3]" aria-hidden />
                <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900">{g.name}</span>
                <span className="text-sm font-semibold tabular-nums text-slate-900">+{fmtBalance(g.amount)}</span>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open === g.id ? "rotate-180" : ""}`} aria-hidden />
              </button>
              {open === g.id && (
                <dl className="space-y-1 px-5 pb-3 pl-12 text-sm sm:px-6 sm:pl-12">
                  {g.details.map((d) => (
                    <div key={d.concept} className="flex justify-between gap-3"><dt className="text-slate-500">{CONCEPT_LABEL[d.concept] ?? d.concept}</dt><dd className="font-semibold tabular-nums text-slate-900">{fmtBalance(d.amount)}</dd></div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------------- agenda
function Agenda({ data, actions }: { data: Dashboard; actions: PageActions }) {
  const [view, setView] = useState<"pending" | "history">("pending");
  const months = agendaMonths(data.obligations, data.plans, ecuadorToday());
  const history = (data.plans ?? []).filter((p) => p.status !== "planned");
  const buttons = (
    <>
      <button type="button" onClick={() => actions.newPlan("expense")} className={btnPrimary}><ArrowUpRight className="h-4 w-4" aria-hidden /> Por pagar</button>
      <button type="button" onClick={() => actions.newPlan("income")} className={btnSecondary}><ArrowDownLeft className="h-4 w-4" aria-hidden /> Por recibir</button>
    </>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex max-w-xl items-start gap-2 text-sm text-slate-600">
          <BellRing aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A24A]" />
          <span>Te avisamos por WhatsApp a las 9 de la mañana: el día 1 de cada mes y el mismo día de cada pago o ingreso que se repite.</span>
        </p>
        <div className="flex flex-wrap gap-2">{buttons}</div>
      </div>
      <Panel
        title={view === "pending" ? "Lo que viene" : "Historial"}
        description={view === "pending" ? "Pagos, ingresos y planes en orden de fecha. Lo atrasado se cuenta hoy." : "Lo que ya se cumplió, se confirmó o se canceló."}
        action={<Segmented label="Ver" value={view} onChange={setView} options={[{ value: "pending", label: "Pendiente" }, { value: "history", label: "Historial" }]} />}
        flush
      >
        {view === "history" ? (
          history.length ? <ul className="divide-y divide-slate-100">{history.map((plan) => <HistoryRow key={plan.id} plan={plan} />)}</ul>
            : <Empty icon={<Check className="h-6 w-6" />} title="Sin historial todavía" text="Lo que marques como cumplido o canceles aparecerá aquí." />
        ) : months.length === 0 ? (
          <Empty pose="calendar" icon={<CalendarRange className="h-6 w-6" />} title="Nada planificado" text="Anota lo que vas a pagar o recibir (arriendo, matrícula, sueldo) y revisa las fechas aquí."
            action={<div className="flex flex-wrap justify-center gap-2">{buttons}</div>} />
        ) : months.map(({ month, items }) => (
          <section key={month} aria-label={monthLabel(month)}>
            <h3 className="bg-slate-50 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 sm:px-6">{monthLabel(month)}</h3>
            <ul className="divide-y divide-slate-100">{items.map((item) => <AgendaRow key={item.key} item={item} actions={actions} />)}</ul>
          </section>
        ))}
      </Panel>
    </>
  );
}

function AgendaRow({ item, actions }: { item: AgendaItem; actions: PageActions }) {
  const income = item.kind === "income";
  const d = new Date(`${item.date}T12:00:00`);
  const o = item.obligation;
  const p = item.plan;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6">
      <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl ${item.late ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>
        <span className="text-base font-semibold leading-none tabular-nums">{d.getDate()}</span>
        <span className="mt-0.5 text-xs font-semibold uppercase">{d.toLocaleDateString("es-EC", { month: "short" }).replace(/\./g, "")}</span>
      </div>
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-semibold text-slate-900">{item.description}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <Badge tone={income ? "violet" : "amber"}>
            {item.repeats ? <Repeat className="h-3 w-3" aria-hidden /> : income ? <ArrowDownLeft className="h-3 w-3" aria-hidden /> : <ArrowUpRight className="h-3 w-3" aria-hidden />}
            {income ? "Por recibir" : "Por pagar"}{item.repeats && o ? ` · ${(FREQUENCY_LABEL[o.frequency] ?? "").toLowerCase()}` : ""}
          </Badge>
          {item.category && <span>{item.category}</span>}
          {item.late && <Badge tone="rose">Atrasado · era el {formatDayShort(item.date)}</Badge>}
        </p>
      </div>
      <p className={`text-lg font-semibold tabular-nums ${income ? "text-emerald-700" : "text-slate-900"}`}>{income ? "+" : "−"}{fmtBalance(item.amount)}</p>
      <div className="flex items-center gap-1.5">
        {o ? (
          <>
            <button type="button" onClick={() => actions.confirmObligation(o)} className={`${btnTiny} bg-emerald-600 text-white hover:bg-emerald-700`}><Check className="h-3.5 w-3.5" aria-hidden /> {income ? "Ya lo recibí" : "Ya pagué"}</button>
            <button type="button" onClick={() => actions.postponeObligation(o)} aria-label={`Más tarde: ${o.description}`} title="Más tarde" className={`${btnTiny} text-slate-600 hover:bg-slate-100`}><Clock className="h-3.5 w-3.5" aria-hidden /></button>
            <button type="button" onClick={() => actions.deleteObligation(o)} aria-label={`${item.repeats ? "Detener serie" : "Quitar"}: ${o.description}`} title={item.repeats ? "Detener serie" : "Quitar"} className={`${btnTiny} text-slate-400 hover:bg-rose-50 hover:text-rose-600`}><Trash2 className="h-3.5 w-3.5" aria-hidden /></button>
          </>
        ) : p ? (
          <>
            <button type="button" onClick={() => actions.completePlan(p)} className={`${btnTiny} bg-emerald-600 text-white hover:bg-emerald-700`}><Check className="h-3.5 w-3.5" aria-hidden /> {income ? "Ya lo recibí" : "Ya pagué"}</button>
            <button type="button" onClick={() => actions.editPlan(p)} aria-label={`Editar ${p.description}`} title="Editar" className={`${btnTiny} text-slate-600 hover:bg-slate-100`}><Pencil className="h-3.5 w-3.5" aria-hidden /></button>
            <button type="button" onClick={() => actions.cancelPlan(p)} aria-label={`Cancelar ${p.description}`} title="Cancelar" className={`${btnTiny} text-slate-400 hover:bg-rose-50 hover:text-rose-600`}><X className="h-3.5 w-3.5" aria-hidden /></button>
          </>
        ) : null}
      </div>
    </li>
  );
}

function HistoryRow({ plan }: { plan: Plan }) {
  const income = plan.kind === "income";
  const done = plan.status === "completed";
  const differs = done && plan.actual_amount && Number(plan.actual_amount) !== Number(plan.amount);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${done ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400"}`}>
        {done ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-semibold ${done ? "text-slate-900" : "text-slate-500 line-through"}`}>{plan.description}</p>
        <p className="text-xs text-slate-500">
          {done
            ? `${plan.source === "payment" ? (income ? "Ingreso confirmado" : "Pago confirmado") : "Cumplido"} el ${formatDate(plan.actual_on)} · ${plan.source === "payment" ? "vencía" : "planificado para"} el ${formatDate(plan.planned_on)}`
            : `Cancelado · era para el ${formatDate(plan.planned_on)}`}
        </p>
      </div>
      <div className="text-right">
        <p className={`text-sm font-semibold tabular-nums ${done ? (income ? "text-emerald-700" : "text-slate-900") : "text-slate-400"}`}>
          {income ? "+" : "−"}{fmtBalance(done && plan.actual_amount ? plan.actual_amount : plan.amount)}
        </p>
        {differs && <p className="text-xs tabular-nums text-slate-400">planificado {fmtBalance(plan.amount)}</p>}
      </div>
    </li>
  );
}
