"use client";

import { useState } from "react";
import { AlertCircle, ArrowDown, ArrowLeftRight, ArrowUp, Banknote, BellRing, Briefcase, Building2, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Gift, HandCoins, Link2, Minus, Plus, Receipt, Sprout, Undo2, Users } from "lucide-react";
import { BigMoney, Card, Eyebrow } from "@/components/user/panel/ui";
import { buildMobilePersonalOverview, type MobileMovementItem, type MobilePersonalOverview } from "@/lib/mobilePersonalView";
import { ecuadorToday, formatDayShort, monthLabel } from "./format";
import type { Dashboard, GroupCashKind, PageActions } from "./types";

// El Resumen de «Mis finanzas» del socio, en el orden y con las tarjetas de la app
// (mobile/src/member/finance/Overview.tsx): saldo con «Gasto» e «Ingreso», dinero libre, últimos
// movimientos, el mes, por pagar y por cobrar, lo que pide atención, metas, interés y grupos.
// Las cifras salen del mismo modelo que usa la app (`buildMobilePersonalOverview`): aquí no se suma.

const COLOR = { income: "#2E7D4F", expense: "#C2412D", payable: "#B7791F", receivable: "#7C5CBF", interest: "#0F766E" };
/** Como `money` de la app: «$1,896.45», «-$35.00». */
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (value: number | string | null | undefined) => currency.format(Number(value ?? 0) || 0);
const signed = (value: number) => `${value >= 0 ? "+" : "−"}${money(Math.abs(value))}`;
/** «Diciembre 2026», como en la app. */
const monthTitle = (month: string) => { const label = monthLabel(month).replace(" de ", " "); return label.charAt(0).toLocaleUpperCase("es-EC") + label.slice(1); };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const link = "min-h-11 text-sm font-bold text-[#1E4D2B] hover:underline";

/** El banco incluye la caja de los grupos que administra; el efectivo y lo apartado son propios. */
function BalanceHero({ data, actions }: { data: Dashboard; actions: PageActions }) {
  const [open, setOpen] = useState(false);
  const { summary, goals } = data;
  const cashEnabled = Boolean(summary.cash_enabled);
  const own = cashEnabled ? Number(summary.bank_balance ?? summary.personal_balance) : Number(summary.personal_balance);
  const bank = data.outlook?.bank ?? (cashEnabled ? undefined : Number(summary.balance));
  const managed = data.linked_groups.length > 0;
  const free = goals?.free ?? Number(summary.personal_balance);
  return (
    <>
      <section className="rounded-[28px] bg-[#1E4D2B] p-5 text-[#F6F5F0] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#C9A24A]">{bank == null ? "Mi parte en banco" : "Total en banco"}</p>
            <BigMoney value={bank ?? own} className="mt-1.5 block text-[40px]" />
          </div>
          {managed && (
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-white/10 px-3.5 text-sm font-semibold text-white">
              {open ? "Ocultar" : "Desglose"}
              {open ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
            </button>
          )}
        </div>
        {managed && !open && <p className="mt-2 text-sm text-white/80">De ese saldo, {money(own)} son tuyos.</p>}
        {managed && open && (
          <dl className="mt-3 space-y-2 text-sm text-white/85">
            <div className="flex justify-between gap-3"><dt>Mi parte</dt><dd className="tabular-nums">{money(own)}</dd></div>
            {data.linked_groups.map((g) => (
              <div key={g.id} className="flex justify-between gap-3"><dt className="min-w-0">{g.name}</dt><dd className="tabular-nums">{money(g.capital_available)}</dd></div>
            ))}
            <div>
              <button type="button" onClick={() => actions.goTo("somaFund")} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
                <span>Fondos de SOMA ›</span><span className="tabular-nums">{money(summary.soma_fund ?? 0)}</span>
              </button>
            </div>
          </dl>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => actions.newMovement("expense")} aria-label="Registrar gasto" className="press inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-white/12 text-base font-bold text-white ring-1 ring-white/10">
            <Minus className="h-5 w-5" aria-hidden /> Gasto
          </button>
          <button type="button" onClick={() => actions.newMovement("income")} aria-label="Registrar ingreso" className="press inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#C9A24A] text-base font-bold text-[#10301B]">
            <Plus className="h-5 w-5" aria-hidden /> Ingreso
          </button>
        </div>
      </section>

      <Card>
        <div className="flex items-baseline justify-between gap-3">
          <Eyebrow>{goals ? "Mi dinero libre" : "Mi dinero"}</Eyebrow>
          <p className={`font-display text-2xl font-extrabold tabular-nums ${free < 0 ? "text-[#C2412D]" : "text-[#1E4D2B]"}`}>{money(free)}</p>
        </div>
        <dl className="mt-3 space-y-2.5 text-[15px]">
          <div className="flex justify-between gap-3"><dt className="text-[#4B5A50]">Mi parte en banco</dt><dd className="font-semibold tabular-nums">{money(own)}</dd></div>
          <div>
            <button type="button" onClick={cashEnabled ? actions.cashTransfer : actions.setupCash} className="flex min-h-11 w-full items-center justify-between gap-3 text-left -my-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#1E4D2B]"><Banknote className="h-4 w-4" aria-hidden />{cashEnabled ? "Efectivo" : "Agregar efectivo"} ›</span>
              <span className="font-semibold tabular-nums">+ {money(cashEnabled ? summary.cash_balance ?? 0 : 0)}</span>
            </button>
          </div>
          {goals && <div className="flex justify-between gap-3"><dt className="text-[#4B5A50]">Apartado en metas</dt><dd className="font-semibold tabular-nums">− {money(goals.totalSaved)}</dd></div>}
          <div className="flex justify-between gap-3 border-t border-[#E4E1D6] pt-2.5 text-sm text-[#4B5A50]"><dt>Total administrado con efectivo</dt><dd className="tabular-nums">{money(summary.balance)}</dd></div>
        </dl>
      </Card>
    </>
  );
}

const KIND: Record<GroupCashKind, { icon: typeof ArrowDown; color: string }> = {
  payment: { icon: ArrowDown, color: COLOR.income },
  loan: { icon: Banknote, color: "#2F5FA8" },
  movement_in: { icon: Plus, color: "#0F766E" },
  movement_out: { icon: ArrowUp, color: COLOR.expense },
  movement_recovery: { icon: Undo2, color: COLOR.income },
  closeout_payout: { icon: Gift, color: "#8A6A1F" },
  closeout_reversal: { icon: Undo2, color: "#8A6A1F" },
  admin_fee_payout: { icon: Briefcase, color: "#0F8FA6" },
  admin_fee_reversal: { icon: Undo2, color: "#0F8FA6" },
  soma_fines: { icon: ArrowLeftRight, color: "#1E4D2B" },
};

function Icon({ icon: Glyph, color }: { icon: typeof ArrowDown; color: string }) {
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1A`, color }}><Glyph className="h-[18px] w-[18px]" aria-hidden /></span>;
}

function Amount({ value, color, balance }: { value: string; color: string; balance: number | null }) {
  return (
    <div className="max-w-[50%] shrink-0 text-right">
      <p className="font-bold tabular-nums" style={{ color }}>{value}</p>
      {balance !== null && <p className="text-sm tabular-nums text-[#4B5A50]">Saldo {money(balance)}</p>}
    </div>
  );
}

/** Una línea como MovementLine de la app: lo propio, o lo de la caja de un grupo con su multa debajo. */
function RecentLine({ item }: { item: MobileMovementItem }) {
  if (item.type === "personal") {
    const income = item.kind === "income";
    const color = item.transfer ? "#4B5A50" : income ? COLOR.income : COLOR.expense;
    const where = item.account === "cash" ? "efectivo" : "banco";
    const subtitle = item.transfer ? `${income ? "Entró al" : "Salió del"} ${where}` : `${item.category ?? (income ? "Ingreso" : "Gasto")}${item.account === "cash" ? " · Efectivo" : ""}`;
    return (
      <li className="flex items-start gap-3 py-2.5">
        <Icon icon={item.transfer ? ArrowLeftRight : income ? ArrowDown : ArrowUp} color={color} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{item.description}</p>
          <p className="text-sm text-[#4B5A50]">{subtitle}</p>
        </div>
        <Amount value={`${income ? "+" : "−"}${money(item.amount)}`} color={color} balance={item.balanceAfter} />
      </li>
    );
  }
  const kind = KIND[item.kind] ?? KIND.payment;
  return (
    <li className="py-2.5">
      <div className="flex items-start gap-3">
        <Icon icon={kind.icon} color={kind.color} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{item.title}</p>
          <span className="mt-1 inline-block rounded-full bg-[#C9A24A]/15 px-2 py-0.5 text-xs font-bold text-[#7A5E1F]">{item.group}</span>
          {item.transfer ? <p className="text-sm text-[#4B5A50]">Traspaso de la caja al Fondo SOMA</p> : item.detail ? <p className="line-clamp-2 text-sm text-[#4B5A50]">{item.detail}</p> : null}
        </div>
        <Amount value={item.transfer ? money(Math.abs(item.amount)) : signed(item.amount)} color={item.transfer ? "#1E4D2B" : item.amount >= 0 ? COLOR.income : COLOR.expense} balance={item.balanceAfter} />
      </div>
      {item.fines.map((fine) => (
        <div key={fine.id} className="ml-[17px] mt-1.5 flex items-start gap-2 border-l-2 border-[#C9A24A]/60 py-1 pl-6">
          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#1E4D2B]">De este pago, {money(fine.amount)} de multa → Fondos de SOMA</p>
            {fine.detail && <p className="text-sm text-[#4B5A50]">{fine.detail}</p>}
          </div>
        </div>
      ))}
    </li>
  );
}

function Recent({ recent, actions }: { recent: MobilePersonalOverview["recent"]; actions: PageActions }) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <Eyebrow>Últimos movimientos</Eyebrow>
        <button type="button" onClick={() => actions.goTo("movements")} className={`-my-2 ${link}`}>Ver todos</button>
      </div>
      <p className="mt-0.5 text-sm text-[#4B5A50]">{recent.wholeAccount ? "De toda la cuenta, con el saldo que dejó cada uno." : "Con el saldo que dejó cada uno."}</p>
      {recent.items.length === 0 && !recent.interest ? (
        <p className="mt-3 text-[15px] text-[#4B5A50]">Aún no hay movimientos este mes.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[#EEEBE2]">
          {recent.items.map((item) => <RecentLine key={item.id} item={item} />)}
          {recent.interest && (
            <li className="flex items-center gap-3 py-2.5">
              <Icon icon={Sprout} color={COLOR.interest} />
              <div className="min-w-0 flex-1">
                <p className="font-bold">Interés del mes</p>
                <p className="text-sm text-[#4B5A50]">{plural(recent.interest.count, "día", "días")}</p>
              </div>
              <p className="shrink-0 font-bold tabular-nums" style={{ color: COLOR.interest }}>+{money(recent.interest.total)}</p>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}

function FlowRow({ label, hint, value, share, color, onClick }: { label: string; hint?: string | null; value: number; share: number; color: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`${label} ${money(value)}: ver el detalle`} className="press -mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-1 text-left">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-bold">{label} {hint && <span className="text-sm font-normal text-[#4B5A50]">{hint}</span>}</span>
        <span className="inline-flex items-center gap-1 font-display text-lg font-extrabold tabular-nums">{money(value)}<ChevronRight className="h-4 w-4 text-[#4B5A50]" aria-hidden /></span>
      </div>
      <div className="mt-1.5 h-3 rounded-full bg-[#F1EFE7]">
        <div className="h-3 rounded-full" style={{ width: `${value > 0 ? Math.max(share * 100, 2) : 0}%`, backgroundColor: color }} />
      </div>
    </button>
  );
}

function Stat({ icon, color, label, value, hint, onClick }: { icon: React.ReactNode; color: string; label: string; value: number; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press min-w-0 rounded-[26px] bg-white p-4 text-left shadow-[0_1px_0_rgba(19,37,26,0.06),0_8px_20px_-12px_rgba(19,37,26,0.25)] sm:p-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1A`, color }}>{icon}</span>
      <p className="mt-2 text-sm text-[#4B5A50]">{label}</p>
      <p className="font-display text-2xl font-extrabold tabular-nums" style={{ color }}>{money(value)}</p>
      <p className="mt-0.5 text-sm text-[#4B5A50]">{hint}</p>
    </button>
  );
}

const tiny = "press inline-flex min-h-11 items-center rounded-full bg-[#E9F1EA] px-3.5 text-sm font-bold text-[#1E4D2B]";

export function MemberOverview({ data, actions }: { data: Dashboard; actions: PageActions }) {
  const today = ecuadorToday();
  const view = buildMobilePersonalOverview(data, today);
  const month = view.month;
  const goals = data.goals;
  const duePlans = (data.plans ?? []).filter((p) => p.status === "planned" && p.planned_on.slice(0, 10) <= today);
  const dueIncome = data.obligations.filter((o) => o.kind === "income" && o.reminder_due);
  const quiet = !duePlans.length && !dueIncome.length && !view.attention.length;
  const interest = view.interest;
  const net = month.net;

  return (
    <div className="space-y-3 md:space-y-4">
      <BalanceHero data={data} actions={actions} />
      <Recent recent={view.recent} actions={actions} />

      <Card>
        <Eyebrow>¿Cómo va tu mes?</Eyebrow>
        <p className="mb-3 mt-0.5 text-sm text-[#4B5A50]">{monthTitle(data.month)}</p>
        {/* Tocar «Entró», «Salió» o una categoría abre Movimientos con solo esos y su total. */}
        <div className="space-y-2">
          <FlowRow label="Entró" hint={month.interest > 0 ? `con ${money(month.interest)} de interés` : null} value={month.income} share={month.incomeShare} color={COLOR.income} onClick={() => actions.showFlow("income")} />
          <FlowRow label="Salió" value={month.expense} share={month.expenseShare} color={COLOR.expense} onClick={() => actions.showFlow("expense")} />
        </div>
        <p className={`mt-3 rounded-2xl px-4 py-3 text-[15px] ${net >= 0 ? "bg-[#E4F1E7] text-[#1E4D2B]" : "bg-[#FBE7E3] text-[#9B2C1C]"}`}>
          {net >= 0 ? "Te quedan " : "Gastaste más de lo que entró: "}<strong className="tabular-nums">{net >= 0 ? "+" : "−"}{money(Math.abs(net))}</strong>{net >= 0 ? " este mes." : "."}
        </p>
        <h3 className="mt-4 font-bold">¿En qué se fue?</h3>
        {month.categories.length ? (
          <ul className="mt-2 space-y-2" aria-label="Gastos del mes por categoría">
            {month.categories.map((c) => (
              <li key={c.key}>
                <button type="button" onClick={() => actions.showFlow("expense", c.key)} aria-label={`${c.name}: ${money(c.amount)}. Ver estos gastos`} className="press -mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-1 text-left">
                  <div className="flex items-baseline justify-between gap-3 text-[15px]">
                    <span className="min-w-0">{c.name}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-[#4B5A50]"><strong className="text-[#13251A]">{money(c.amount)}</strong> · {Math.round(c.share * 100)} %<ChevronRight className="h-4 w-4" aria-hidden /></span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[#F3EFE6]">
                    <div className="h-2 rounded-full bg-[#E58A7A]" style={{ width: `${Math.max(c.width * 100, 2)}%` }} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[15px] text-[#4B5A50]">Aún no hay gastos este mes.</p>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Stat icon={<Receipt className="h-[18px] w-[18px]" aria-hidden />} color={COLOR.payable} label="Por pagar" value={view.payables.total}
          hint={view.payables.count ? plural(view.payables.count, "pago pendiente", "pagos pendientes") : "Sin pagos pendientes"} onClick={() => actions.goTo("planning")} />
        <Stat icon={<HandCoins className="h-[18px] w-[18px]" aria-hidden />} color={COLOR.receivable} label="Por cobrar" value={view.receivables.total}
          hint={view.receivables.count ? plural(view.receivables.count, "préstamo activo", "préstamos activos") : "Nadie te debe"} onClick={() => actions.goTo("receivables")} />
      </div>

      <Card>
        <Eyebrow>Requiere atención</Eyebrow>
        <ul className="mt-2 space-y-3">
          {duePlans.map((plan) => (
            <li key={plan.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold">{plan.description} · {money(plan.amount)}</p>
                <p className="text-sm text-[#4B5A50]">{formatDayShort(plan.planned_on)}</p>
              </div>
              <button type="button" onClick={() => actions.completePlan(plan)} className={tiny}>{plan.kind === "income" ? "Ya lo recibí" : "Ya pagué"}</button>
            </li>
          ))}
          {dueIncome.map((obligation) => (
            <li key={obligation.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold">{obligation.description} · {money(obligation.amount)}</p>
                <p className="text-sm text-[#4B5A50]">Por recibir · {formatDayShort(obligation.due_on)}</p>
              </div>
              <button type="button" onClick={() => actions.confirmObligation(obligation)} className={tiny}>Ya lo recibí</button>
            </li>
          ))}
          {quiet ? (
            <li className="flex items-center gap-2.5 text-[15px] text-[#4B5A50]"><CheckCircle2 className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden />Sin recordatorios pendientes por ahora.</li>
          ) : view.attention.map((item) => {
            const obligation = item.kind === "payment" ? data.obligations.find((o) => o.id === item.id) : undefined;
            const loan = item.kind === "loan" ? data.loans.find((l) => l.id === item.id) : undefined;
            const payment = item.kind === "payment";
            return (
              <li key={`${item.kind}${item.id}`} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: payment ? "#FBF1DD" : "#EEE7FA", color: payment ? COLOR.payable : COLOR.receivable }}>
                  {payment ? <AlertCircle className="h-[18px] w-[18px]" aria-hidden /> : <BellRing className="h-[18px] w-[18px]" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{item.title}</p>
                  <p className="text-sm text-[#4B5A50]">{payment ? `Venció el ${formatDayShort(item.detail)}` : item.detail}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <p className="font-bold tabular-nums" style={loan ? { color: COLOR.receivable } : undefined}>{money(item.amount)}</p>
                  {obligation && <button type="button" onClick={() => actions.confirmObligation(obligation)} className={tiny}>Ya pagué</button>}
                  {loan && <button type="button" onClick={() => actions.loanPayment(loan)} className={tiny}>Me devolvió</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {goals && goals.goals.length > 0 && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <Eyebrow>Tus metas</Eyebrow>
            <button type="button" onClick={() => actions.goTo("goals")} className={`-my-2 ${link}`}>Ver metas</button>
          </div>
          <ul className="mt-2 space-y-3">
            {goals.goals.slice(0, 3).map((goal) => (
              <li key={goal.id}>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="min-w-0 font-bold">{goal.name}</span>
                  <span className="shrink-0 tabular-nums text-[#4B5A50]"><strong className="text-[#13251A]">{money(goal.plan.saved)}</strong> de {money(goal.target_amount)}</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-[#EFE7D1]">
                  <div className="h-2 rounded-full bg-[#C9A24A]" style={{ width: `${Math.min(goal.plan.progress * 100, 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-[#4B5A50]">Libre para gastar: <strong className="tabular-nums text-[#1E4D2B]">{money(goals.free)}</strong> · apartado {money(goals.totalSaved)}</p>
        </Card>
      )}

      {interest && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <Eyebrow>Interés del banco</Eyebrow>
            <button type="button" onClick={() => actions.goTo("interest")} className={`-my-2 ${link}`}>{interest.enabled ? "Ver detalle" : "Activar"}</button>
          </div>
          {interest.enabled && interest.next ? (
            <>
              <p className="mt-2 text-sm text-[#4B5A50]">Próximo interés · {formatDayShort(interest.next.on)}</p>
              <p className="font-display text-[28px] font-extrabold tabular-nums" style={{ color: COLOR.interest }}>+{money(interest.next.amount)}</p>
            </>
          ) : (
            <p className="mt-2 text-[15px] text-[#4B5A50]">{interest.enabled ? "Calculando el próximo interés." : "Si tu cuenta paga interés cada día, actívalo y SOMA lo registra por ti."}</p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[["Este mes", interest.monthTotal], ["Este año", interest.yearTotal]].map(([label, value]) => (
              <div key={label as string} className="rounded-2xl bg-[#F6F5F0] px-4 py-3">
                <p className="text-sm text-[#4B5A50]">{label}</p>
                <p className="font-display text-xl font-extrabold tabular-nums" style={{ color: COLOR.interest }}>+{money(value as number)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <Eyebrow>Grupos que administras</Eyebrow>
        {view.groups.length === 0 ? (
          <p className="mt-2 text-[15px] text-[#4B5A50]">Si administras un grupo, súmalo para ver su caja dentro de tu total.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {view.groups.map((group) => (
              <li key={group.id} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4EEDC] text-[#8A6A1F]"><Users className="h-[18px] w-[18px]" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{group.name}</p>
                  <p className="text-sm text-[#4B5A50]">Caja disponible{group.somaFund > 0 ? ` · Fondos de SOMA ${money(group.somaFund)}` : ""}</p>
                </div>
                <p className="shrink-0 font-bold tabular-nums">{money(group.capital)}</p>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={actions.manageGroups} className="press mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#1E4D2B] text-base font-bold text-[#1E4D2B]">
          <Link2 className="h-5 w-5" aria-hidden /> {view.groups.length ? "Sumar o quitar grupos" : "Sumar un grupo que administro"}
        </button>
        {(data.soma_fund_movements?.length ?? 0) > 0 && (
          <button type="button" onClick={() => actions.goTo("somaFund")} className={`mt-2 inline-flex w-full items-center justify-center gap-1.5 ${link}`}>
            <Building2 className="h-4 w-4" aria-hidden /> Ver Fondos de SOMA
          </button>
        )}
      </Card>
    </div>
  );
}
