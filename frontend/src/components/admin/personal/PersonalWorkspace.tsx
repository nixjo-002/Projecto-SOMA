"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { SomaMascot } from "@/components/ui/SomaMascot";
import ConfirmationModal from "@/components/ui/ConfirmationModal";
import { formatMemberName } from "@/lib/memberName";
import { fmt, formatDate, shiftMonthKey } from "./format";
import { GroupsDialog } from "./GroupsDialog";
import { InterestPanel } from "./InterestPanel";
import { CompletePlanForm, GoalForm, GoalMoveForm, LoanForm, LoanPaymentForm, MovementForm, CashSetupForm, CashTransferForm, PlanForm, PostponeForm } from "./Forms";
import { MonthNav } from "./MonthNav";
import { SomaFundPanel } from "./SomaFundPanel";
import { MovementsPanel } from "./MovementsPanel";
import { Overview } from "./Overview";
import { lazyComponent } from "@/components/ui/lazyComponent";

// La vista del socio en el celular (como la app) se descarga solo en el celular: el admin y la PC
// no la necesitan y el presupuesto de JavaScript de estas páginas no la admite (budgets.json).
const panels = () => import("./MemberPanels");
type Props<K extends string, M> = M extends Record<K, (props: infer P) => unknown> ? P : never;
type Panels = typeof import("./MemberPanels");
const MemberOverview = lazyComponent<Props<"MemberOverview", typeof import("./MemberOverview")>>(() => import("./MemberOverview").then((m) => ({ default: m.MemberOverview })));
const MemberTabs = lazyComponent<Props<"MemberTabs", typeof import("./MemberTabs")>>(() => import("./MemberTabs").then((m) => ({ default: m.MemberTabs })));
const MemberMovements = lazyComponent<Props<"MemberMovements", Panels>>(() => panels().then((m) => ({ default: m.MemberMovements })));
const MemberPlanner = lazyComponent<Props<"MemberPlanner", Panels>>(() => panels().then((m) => ({ default: m.MemberPlanner })));
const MemberReceivables = lazyComponent<Props<"MemberReceivables", Panels>>(() => panels().then((m) => ({ default: m.MemberReceivables })));
const MemberInterest = lazyComponent<Props<"MemberInterest", Panels>>(() => panels().then((m) => ({ default: m.MemberInterest })));
const MemberSomaFund = lazyComponent<Props<"MemberSomaFund", Panels>>(() => panels().then((m) => ({ default: m.MemberSomaFund })));
import { usePhoneView } from "@/components/user/PhoneOrDesktop";
import { PlanningPanel } from "./PlanningPanel";
import { ReceivablesPanel } from "./ReceivablesPanel";
import type { FlowPreset, Goal, LinkedGroup, MovementKind, Obligation, PageActions, PersonalLoan, Plan, Tab, Transaction } from "./types";
import { Voidable } from "./voidable";
import { api, personalApi, usePersonalDashboard } from "./usePersonal";
import { btnPrimary, Eyebrow, MemberMascot } from "./ui";

type Dialog =
  | null
  | { type: "movement"; kind?: MovementKind }
  | { type: "cashSetup" }
  | { type: "cashTransfer" }
  | { type: "loan" }
  | { type: "groups" }
  | { type: "loanPayment"; loan: PersonalLoan }
  | { type: "postponeLoan"; loan: PersonalLoan }
  | { type: "postponeObligation"; obligation: Obligation }
  | { type: "plan"; kind: MovementKind; plan?: Plan; month?: string }
  | { type: "completePlan"; plan: Plan }
  | { type: "goal"; goal?: Goal }
  | { type: "goalMove"; goal: Goal; kind: "deposit" | "withdrawal" };

type Confirm =
  | null
  | { type: "payment"; obligation: Obligation }
  | { type: "deleteObligation"; obligation: Obligation }
  | { type: "unlink"; group: LinkedGroup }
  | { type: "cancelPlan"; plan: Plan }
  | { type: "archiveGoal"; goal: Goal }
  | { type: "void"; transaction: Transaction }
  | { type: "remove" };

/** "rosa elena" → "Rosa": el saludo usa solo el primer nombre, con mayúscula inicial. */
const firstName = (name?: string) => {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first ? first.charAt(0).toLocaleUpperCase("es-EC") + first.slice(1).toLocaleLowerCase("es-EC") : "";
};

// Las mismas secciones que la app, en su orden: las metas viven dentro de Planificar.
const TABS: { id: Tab; label: string }[] = [
  { id: "summary", label: "Resumen" },
  { id: "movements", label: "Movimientos" },
  { id: "planning", label: "Planificar" },
  { id: "receivables", label: "Me deben" },
  { id: "interest", label: "Interés" },
  { id: "somaFund", label: "Fondos de SOMA" },
];

/**
 * La gestión personal completa (resumen, planificación, interés, cobros, movimientos y sus
 * formularios). La usan el admin (`userId` real) y el propio usuario (`member`, `userId` = "me"):
 * el usuario maneja todo lo suyo, pero no puede quitar la gestión ni editar los feriados, que
 * son de todos. El backend vuelve a exigir lo mismo.
 */
export function PersonalWorkspace({ userId, member = false, onTitle }: { userId: string; member?: boolean; onTitle?: (title: string) => void }) {
  const [tab, setTab] = useState<Tab>("summary");
  const [flowPreset, setFlowPreset] = useState<FlowPreset | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [saving, setSaving] = useState(false);
  const { data, month, setMonth, loadError, load } = usePersonalDashboard(userId);
  // El socio en el celular ve «Mis finanzas» como en la app; en la PC, el panel de siempre.
  const phone = usePhoneView();
  const app = member && phone === true;

  useEffect(() => {
    if (data) onTitle?.(formatMemberName(data.profile));
  }, [data, onTitle]);

  // Un abono que completa una meta: SOMA lo celebra (como en la app). Solo el socio.
  const celebrateGoal = useRef<string | null>(null);
  useEffect(() => {
    const id = celebrateGoal.current;
    if (!id || !data) return;
    celebrateGoal.current = null;
    const goal = data.goals?.goals.find((g) => g.id === id);
    if (!goal?.plan.achieved) return;
    toast(
      <span className="flex items-center gap-3">
        <SomaMascot pose="success" size={60} />
        <span><b className="block font-display text-base text-[#1E4D2B]">¡Meta cumplida!</b>{goal.name}</span>
      </span>,
    );
  }, [data]);

  const actions: PageActions = useMemo(
    () => ({
      goTo: (next) => {
        setFlowPreset(null);
        setTab(next);
      },
      showFlow: (kind, category = null) => {
        setFlowPreset({ kind, category });
        setTab("movements");
      },
      newMovement: (kind) => setDialog({ type: "movement", kind }),
      setupCash: () => setDialog({ type: "cashSetup" }),
      cashTransfer: () => setDialog({ type: "cashTransfer" }),
      newLoan: () => setDialog({ type: "loan" }),
      confirmObligation: (obligation) => setConfirm({ type: "payment", obligation }),
      postponeObligation: (obligation) => setDialog({ type: "postponeObligation", obligation }),
      deleteObligation: (obligation) => setConfirm({ type: "deleteObligation", obligation }),
      loanPayment: (loan) => setDialog({ type: "loanPayment", loan }),
      postponeLoan: (loan) => setDialog({ type: "postponeLoan", loan }),
      manageGroups: () => setDialog({ type: "groups" }),
      newPlan: (kind, month) => setDialog({ type: "plan", kind, month }),
      editPlan: (plan) => setDialog({ type: "plan", kind: plan.kind, plan }),
      completePlan: (plan) => setDialog({ type: "completePlan", plan }),
      cancelPlan: (plan) => setConfirm({ type: "cancelPlan", plan }),
      newGoal: () => setDialog({ type: "goal" }),
      editGoal: (goal) => setDialog({ type: "goal", goal }),
      moveGoal: (goal, kind) => setDialog({ type: "goalMove", goal, kind }),
      archiveGoal: (goal) => setConfirm({ type: "archiveGoal", goal }),
      voidTransaction: (transaction) => setConfirm({ type: "void", transaction }),
    }),
    [],
  );

  // Lo anotado a mano se puede eliminar desde cualquier lista de movimientos.
  const voidable = useMemo(
    () => (data ? { manual: new Map((data.transactions ?? []).filter((t) => t.can_void).map((t) => [t.id, t])), onVoid: actions.voidTransaction } : null),
    [data, actions],
  );

  const closeDialog = () => setDialog(null);

  /** Ejecuta la acción confirmada. Cada una envía solo lo necesario (p. ej. únicamente el vencimiento elegido). */
  const runConfirmed = async () => {
    if (!confirm || saving) return;
    setSaving(true);
    try {
      if (confirm.type === "payment") {
        await api(`${personalApi(userId)}/obligations/${confirm.obligation.id}/confirm`, "POST", { dueOn: confirm.obligation.due_on.slice(0, 10) });
        toast.success(confirm.obligation.kind === "income" ? "Ingreso confirmado." : "Pago confirmado.");
      } else if (confirm.type === "deleteObligation") {
        await api(`${personalApi(userId)}/obligations/${confirm.obligation.id}/deactivate`, "POST", { dueOn: confirm.obligation.due_on.slice(0, 10) });
        toast.success("Pendiente eliminado.");
      } else if (confirm.type === "cancelPlan") {
        await api(`${personalApi(userId)}/plans/${confirm.plan.id}/cancel`, "POST");
        toast.success("Planificación cancelada.");
      } else if (confirm.type === "archiveGoal") {
        await api(`${personalApi(userId)}/goals/${confirm.goal.id}/archive`, "POST");
        toast.success("Meta archivada.");
      } else if (confirm.type === "void") {
        await api(`${personalApi(userId)}/transactions/${confirm.transaction.id}/void`, "POST");
        toast.success("Movimiento eliminado. Saldo actualizado.");
      } else if (confirm.type === "unlink") {
        await api(`${personalApi(userId)}/groups/${confirm.group.id}/unlink`, "POST");
        toast.success("Grupo desvinculado.");
      } else {
        await api(`${personalApi(userId)}/remove`, "POST");
        window.location.href = "/admin/personal";
        return;
      }
      setConfirm(null);
      await load();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "No se pudo completar la acción.");
    } finally {
      setSaving(false);
    }
  };

  const confirmCopy = (() => {
    if (!confirm) return { title: "", message: "", text: "", type: "danger" as const };
    switch (confirm.type) {
      case "payment":
        if (confirm.obligation.kind === "income") return {
          type: "success" as const, title: "Confirmar ingreso", text: "Sí, ya lo recibí",
          message: `${confirm.obligation.description} · se sumarán ${fmt(confirm.obligation.amount)} a tu banco.`,
        };
        return { type: "success" as const, title: "Confirmar pago realizado", text: "Sí, ya pagué",
          message: `${confirm.obligation.description}: se descontarán ${fmt(confirm.obligation.amount)} del dinero personal y se registrará el pago. Confirma únicamente si ya lo realizaste.` };
      case "deleteObligation":
        return { type: "danger" as const, title: confirm.obligation.kind === "income" ? "Eliminar ingreso pendiente" : "Eliminar pago pendiente", text: "Eliminar pendiente",
          message: `Se retirará ${confirm.obligation.description} (${fmt(confirm.obligation.amount)}) de los pendientes y se detendrán sus repeticiones. Los movimientos ya confirmados y el saldo registrado se conservarán.` };
      case "cancelPlan":
        return { type: "danger" as const, title: "Cancelar planificación", text: "Cancelar planificación",
          message: `${confirm.plan.description} (${fmt(confirm.plan.amount)}) dejará de contarse en la planificación. No se registra ni se borra ningún movimiento real.` };
      case "archiveGoal":
        return { type: "danger" as const, title: "Archivar meta", text: "Archivar",
          message: confirm.goal.plan.saved > 0
            ? `${confirm.goal.name} se quitará de tus metas y sus ${fmt(confirm.goal.plan.saved)} apartados quedarán libres. Tu saldo no cambia.`
            : `${confirm.goal.name} se quitará de tus metas. Tu saldo no cambia.` };
      case "void": {
        const t = confirm.transaction;
        return { type: "danger" as const, title: "¿Eliminar movimiento?", text: "Sí, eliminar",
          message: `${t.description} · ${formatDate(t.occurred_on)}. Tu saldo en ${t.account === "cash" ? "efectivo" : "banco"} ${t.kind === "income" ? "bajará" : "subirá"} ${fmt(t.amount)}. Se conserva el registro de la anulación.` };
      }
      case "unlink":
        return { type: "danger" as const, title: "Desvincular grupo", text: "Desvincular",
          message: `El capital de ${confirm.group.name} dejará de formar parte de los valores personales.` };
      default:
        return { type: "danger" as const, title: "Eliminar gestión personal", text: "Eliminar gestión",
          message: "El historial se conservará y podrás habilitar nuevamente la gestión." };
    }
  })();

  const showMonth = tab === "summary" || tab === "movements";

  return (
    <MemberMascot.Provider value={member}>
    <Voidable.Provider value={voidable}>
      <div className="space-y-6">
        {/* En el celular el socio ya tiene las pestañas de abajo (como en la app): el enlace sobra. */}
        <Link href={member ? "/dashboard" : "/admin/personal"} className={`${app ? "hidden" : "inline-flex"} min-h-11 items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800`}>
          <ArrowLeft className="h-4 w-4" />
          {member ? "Mis grupos" : "Gestión personal"}
        </Link>

        {loadError ? (
          <div className={app ? "rounded-[26px] bg-[#E9F1EA] px-6 py-8 text-center" : "rounded-3xl bg-white p-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-slate-900/[0.06]"}>
            {app && <p className="font-display text-[19px] font-extrabold text-[#1E4D2B]">Mis finanzas</p>}
            <p className={app ? "mt-1 text-sm text-[#4B5A50]" : "text-slate-600"}>{loadError}</p>
            <button type="button" onClick={load} className={app ? "press mt-4 min-h-12 rounded-2xl bg-[#1E4D2B] px-6 font-extrabold text-white" : `${btnPrimary} mt-4`}>Reintentar</button>
          </div>
        ) : !data ? (
          <div className="animate-pulse space-y-5" aria-label="Cargando gestión personal">
            <div className="h-14 w-2/3 rounded-2xl bg-slate-200" />
            <div className="h-56 rounded-3xl bg-slate-200" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-2xl bg-slate-200" />)}</div>
          </div>
        ) : (
          <>
            <header className={`${app ? "hidden" : "flex"} flex-wrap items-end justify-between gap-4`}>
              <div>
                <Eyebrow className="!text-[#8A6A1F]">{member ? "Mis finanzas" : "Economía personal"}</Eyebrow>
                <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-[#13251A]">{member ? `Hola, ${firstName(data.profile.first_name)}` : formatMemberName(data.profile)}</h1>
                <p className="mt-1.5 text-sm text-slate-500">{member ? "Cuánto tienes, en qué se va y para qué estás ahorrando." : "Tu dinero, tus compromisos y tus cobros en un solo lugar."}</p>
              </div>
              <div className="flex items-center gap-2">
                {showMonth && <MonthNav month={month} onChange={setMonth} />}
                <details className="relative">
                  <summary aria-label="Opciones de gestión" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-xl bg-white text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-slate-900/[0.06] hover:bg-slate-50">
                    <MoreHorizontal className="h-5 w-5" />
                  </summary>
                  <div className="absolute right-0 z-20 mt-2 w-60 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-900/10">
                    <button type="button" onClick={() => setDialog({ type: "groups" })} className="min-h-11 w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50">{member ? "Sumar un grupo que administro" : "Administrar grupos vinculados"}</button>
                    {!member && <button type="button" onClick={() => setConfirm({ type: "remove" })} className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-rose-700 hover:bg-rose-50">Eliminar gestión personal</button>}
                  </div>
                </details>
              </div>
            </header>

            {app ? (
              <>
                <MemberTabs tab={tab} onTab={actions.goTo} showSomaFund={(data.soma_fund_movements?.length ?? 0) > 0} />
              </>
            ) : (
            <nav aria-label="Secciones de gestión personal" className="sticky top-14 z-30 -mx-1 flex gap-1 overflow-x-auto rounded-2xl bg-slate-100 p-1.5 shadow-sm lg:static lg:shadow-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {/* «Fondos de SOMA» solo aparece cuando algún grupo vinculado manda sus multas al fondo. */}
              {TABS.filter(({ id }) => id !== "somaFund" || (data.soma_fund_movements?.length ?? 0) > 0).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => actions.goTo(id)}
                  aria-current={tab === id || (id === "planning" && tab === "goals") ? "page" : undefined}
                  className={`min-h-11 flex-1 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition ${tab === id || (id === "planning" && tab === "goals") ? "bg-white text-[#1E4D2B] shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                >
                  {label}
                  {id === "interest" && data.interest?.settings.enabled && <span aria-hidden className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-teal-500 align-middle" />}
                </button>
              ))}
            </nav>
            )}

            {tab === "summary" && (app ? <MemberOverview data={data} actions={actions} /> : <Overview data={data} actions={actions} />)}
            {app ? (
              <>
                {(tab === "planning" || tab === "goals") && <MemberPlanner data={data} actions={actions} goals={tab === "goals"} />}
                {tab === "interest" && <MemberInterest userId={userId} data={data} onChanged={load} />}
                {tab === "receivables" && <MemberReceivables data={data} actions={actions} />}
                {tab === "movements" && <MemberMovements key={`${flowPreset?.kind ?? "all"}:${flowPreset?.category ?? ""}`} data={data} month={month} onMonth={(delta) => setMonth(shiftMonthKey(month, delta))} preset={flowPreset} />}
                {tab === "somaFund" && <MemberSomaFund data={data} />}
              </>
            ) : (
              <>
                {(tab === "planning" || tab === "goals") && <PlanningPanel data={data} actions={actions} goals={tab === "goals"} />}
                {tab === "interest" && <InterestPanel userId={userId} data={data} onChanged={load} canEditHolidays={!member} />}
                {tab === "receivables" && <ReceivablesPanel data={data} actions={actions} />}
                {tab === "movements" && <MovementsPanel data={data} actions={actions} preset={flowPreset} />}
                {tab === "somaFund" && <SomaFundPanel data={data} />}
              </>
            )}
          </>
        )}
      </div>

      {data && dialog?.type === "movement" && <MovementForm userId={userId} data={data} initialKind={dialog.kind} onClose={closeDialog} onSaved={load} />}
      {data && dialog?.type === "cashSetup" && <CashSetupForm userId={userId} data={data} onClose={closeDialog} onSaved={load} />}
      {data && dialog?.type === "cashTransfer" && <CashTransferForm userId={userId} data={data} onClose={closeDialog} onSaved={load} />}
      {dialog?.type === "loan" && <LoanForm userId={userId} onClose={closeDialog} onSaved={load} />}
      {dialog?.type === "loanPayment" && <LoanPaymentForm userId={userId} loan={dialog.loan} onClose={closeDialog} onSaved={load} />}
      {dialog?.type === "postponeLoan" && (
        <PostponeForm title="Posponer recordatorio de cobro" subtitle={dialog.loan.borrower_name} url={`${personalApi(userId)}/loans/${dialog.loan.id}/postpone`} onClose={closeDialog} onSaved={load} />
      )}
      {dialog?.type === "postponeObligation" && (
        <PostponeForm title="Posponer recordatorio de pago" subtitle={dialog.obligation.description} url={`${personalApi(userId)}/obligations/${dialog.obligation.id}/postpone`} onClose={closeDialog} onSaved={load} />
      )}
      {data && dialog?.type === "plan" && <PlanForm key={dialog.plan?.id ?? `${dialog.kind}${dialog.month ?? ""}`} userId={userId} data={data} plan={dialog.plan} initialKind={dialog.kind} month={dialog.month} onClose={closeDialog} onSaved={load} />}
      {dialog?.type === "goal" && <GoalForm key={dialog.goal?.id ?? "new"} userId={userId} goal={dialog.goal} onClose={closeDialog} onSaved={load} />}
      {data && dialog?.type === "goalMove" && <GoalMoveForm userId={userId} goal={dialog.goal} kind={dialog.kind} free={data.goals?.free ?? 0} onClose={closeDialog}
        onSaved={() => { if (member && dialog.kind === "deposit" && !dialog.goal.plan.achieved) celebrateGoal.current = dialog.goal.id; return load(); }} />}
      {dialog?.type === "completePlan" && <CompletePlanForm userId={userId} plan={dialog.plan} onClose={closeDialog} onSaved={load} />}
      {data && dialog?.type === "groups" && (
        <GroupsDialog userId={userId} data={data} onClose={closeDialog} onSaved={load} onUnlink={(group) => { closeDialog(); setConfirm({ type: "unlink", group }); }} />
      )}

      <ConfirmationModal
        loading={saving}
        isOpen={Boolean(confirm)}
        onClose={() => { if (!saving) setConfirm(null); }}
        onConfirm={runConfirmed}
        type={confirmCopy.type}
        title={confirmCopy.title}
        message={confirmCopy.message}
        confirmText={confirmCopy.text}
      />
    </Voidable.Provider>
    </MemberMascot.Provider>
  );
}
