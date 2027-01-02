import { fullAmounts, withdrawal } from "./fundWithdrawal";
import { reversalEffect } from "./amountLabels";
import { s as ui } from "../ui";
import { feedback } from "../../components/SomaMascot";
import { descriptionSuggestions } from "./descriptionSuggestions";
import React, { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { longDay, money } from "../format";
import { dayParts, parseAmount, requestId } from "./input";
import { Chips, DateField, Field, FormError, GhostButton, MoneyBox, Note, PrimaryButton, Segmented, Sheet, TextBox } from "./kit";
import type { Transaction, Goal, Kind, MyFinance, Obligation, PersonalLoan, Plan } from "./types";

// Formularios de «Mis finanzas»: los mismos de la web del socio (frontend/.../personal/Forms.tsx),
// con los mismos cuerpos hacia /personal-management/me. El servidor valida y calcula todo.

export type Send = (path: string, body: object, method?: "POST" | "PUT") => Promise<unknown>;

export type Dialog =
  | { type: "void"; transaction: Transaction }
  | { type: "movement"; kind: Kind; account?: "bank" | "cash" }
  | { type: "cashSetup" }
  | { type: "fundIncome" }
  | { type: "cashTransfer" }
  | { type: "plan"; kind: Kind; savingGoal?: boolean; month?: string; plan?: Plan }
  | { type: "completePlan"; plan: Plan }
  | { type: "cancelPlan"; plan: Plan }
  | { type: "confirmObligation"; obligation: Obligation }
  | { type: "postponeObligation"; obligation: Obligation }
  | { type: "deleteObligation"; obligation: Obligation }
  | { type: "goal"; goal: Goal }
  | { type: "goalMove"; goal: Goal; kind: "deposit" | "withdrawal" }
  | { type: "archiveGoal"; goal: Goal }
  | { type: "goalDebt"; goal: Goal }
  | { type: "loan" }
  | { type: "loanPayment"; loan: PersonalLoan }
  | { type: "postponeLoan"; loan: PersonalLoan }
  | { type: "groups" }
  | { type: "unlinkGroup"; group: { id: string; name: string } };

type Props = { dialog: Dialog; data: MyFinance; today: string; send: Send; get: (path: string) => Promise<unknown>; onClose: () => void; onDone: (message: string) => void; onSwitch?: (dialog: Dialog) => void };

function useSubmit(onDone: (message: string) => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<unknown>, success: string) => {
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      await work();
      onDone(success);
    } catch (caught) {
      feedback("error");
      setError(caught instanceof Error && caught.message ? caught.message : "No se pudo guardar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, setError, run };
}

const dateOnly = (value: string) => value.slice(0, 10);

const DescriptionChips = React.memo(function DescriptionChips({
  items, typed, onPick,
}: { items: string[]; typed: string; onPick: (label: string) => void }) {
  const search = useMemo(() => descriptionSuggestions(items), [items]);
  return <Chips items={search(typed)} onPick={onPick} />;
});

const CategoryChips = React.memo(function CategoryChips({ data, kind, value, onChange }: { data: MyFinance; kind: Kind; value: string; onChange: (id: string) => void }) {
  const items = data.categories.filter((c) => c.kind === kind && c.name !== "Intereses").map((c) => ({ key: c.id, label: c.name }));
  if (!items.length) return null;
  return (
    <Field label="Categoría (opcional)">
      <Chips items={items} selected={value} onPick={(id) => onChange(id === value ? "" : id)} />
    </Field>
  );
});

export function FinanceDialog(props: Props) {
  const { dialog } = props;
  switch (dialog.type) {
    case "movement":
      return <MovementForm {...props} initialKind={dialog.kind} />;
    case "cashSetup":
      return <CashSetupForm {...props} />;
    case "fundIncome":
      return <FundIncomeForm {...props} />;
    case "cashTransfer":
      return <CashTransferForm {...props} />;
    case "plan":
      return <PlanForm {...props} initialKind={dialog.kind} plan={dialog.plan} />;
    case "confirmObligation":
      return dialog.obligation.kind === "expense"
        ? <DebtPaymentForm {...props} debt={dialog.obligation} />
        : <ConfirmForm {...props} />;
    case "completePlan":
      if (dialog.plan.kind === "expense") return <DebtPaymentForm {...props} debt={dialog.plan} />;
      return <CompletePlanForm {...props} plan={dialog.plan} />;
    case "goal":
      return <GoalForm {...props} goal={dialog.goal} />;
    case "goalDebt":
      return <GoalDebtForm {...props} goal={dialog.goal} />;
    case "goalMove":
      return <GoalMoveForm {...props} goal={dialog.goal} kind={dialog.kind} />;
    case "loan":
      return <LoanForm {...props} />;
    case "loanPayment":
      return <LoanPaymentForm {...props} loan={dialog.loan} />;
    case "postponeObligation":
      return <PostponeForm {...props} title="Recordar más tarde" subtitle={`${dialog.obligation.description} · ${money(Number(dialog.obligation.amount))}`} path={`obligations/${dialog.obligation.id}/postpone`} />;
    case "postponeLoan":
      return <PostponeForm {...props} title="Cobrar más tarde" subtitle={`${dialog.loan.borrower_name} · te debe ${money(Number(dialog.loan.outstanding_amount))}`} path={`loans/${dialog.loan.id}/postpone`} />;
    case "groups":
      return <GroupsForm {...props} />;
    default:
      return <ConfirmForm {...props} />;
  }
}

// ------------------------------------------------------------------ movimiento
function MovementForm({ dialog, data, today, send, onClose, onDone, initialKind }: Props & { initialKind: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [occurredOn, setOccurredOn] = useState(today);
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [account, setAccount] = useState<"bank" | "cash">(dialog.type === "movement" && data.cash_view ? dialog.account ?? "bank" : "bank");
  const { saving, error, setError, run } = useSubmit(onDone);
  const income = kind === "income";
  const withCash = !!data.cash_view;
  const submit = () => {
    const value = parseAmount(amount);
    if (!description.trim()) return setError("Escribe en qué fue.");
    if (value === null) return setError("Escribe un monto válido, por ejemplo 12.50.");
    const body = { kind, description: description.trim(), amount: value, occurredOn, categoryId: categoryId || undefined, notes: notes.trim() || undefined, ...(withCash && account === "cash" ? { account } : {}) };
    void run(() => send("transactions", body), income ? "Ingreso registrado." : "Gasto registrado.");
  };
  return (
    <Sheet visible title={income ? "Registrar ingreso" : "Registrar gasto"} subtitle="Algo que ya pasó: cambia tu saldo desde hoy." busy={saving} onClose={onClose}>
      <Segmented value={kind} onChange={(next) => { setKind(next); setCategoryId(""); }} options={[{ value: "expense", label: "Gasto" }, { value: "income", label: "Ingreso" }]} />
      <Field label="¿Cuánto?">
        <MoneyBox value={amount} onChange={setAmount} />
      </Field>
      {withCash ? (
        <Field label={income ? "¿Dónde entró?" : "¿Con qué pagaste?"}>
          <Segmented value={account} onChange={setAccount} options={[{ value: "bank", label: "Cuenta del banco" }, { value: "cash", label: "Efectivo" }]} />
        </Field>
      ) : null}
      <Field label={income ? "¿De dónde vino?" : "¿En qué fue?"}>
        <TextBox value={description} onChangeText={setDescription} placeholder={income ? "Ej.: Sueldo" : "Ej.: Supermercado"} maxLength={255} accessibilityLabel="Descripción" />
        <DescriptionChips items={data.descriptions} typed={description} onPick={setDescription} />
      </Field>
      <Field label="Fecha">
        <DateField value={occurredOn} onChange={setOccurredOn} today={today} max={today} />
      </Field>
      <CategoryChips data={data} kind={kind} value={categoryId} onChange={setCategoryId} />
      <Field label="Nota (opcional)">
        <TextBox value={notes} onChangeText={setNotes} multiline maxLength={2000} accessibilityLabel="Nota" />
      </Field>
      <FormError text={error} />
      <PrimaryButton label={income ? "Guardar ingreso" : "Guardar gasto"} busy={saving} onPress={submit} />
    </Sheet>
  );
}

// ------------------------------------------------------------------ efectivo
// Efectivo (docs/efectivo.md): los mismos formularios que la web (Forms.tsx), mismos cuerpos.
function CashSetupForm({ data, send, onClose, onDone }: Props) {
  const cash = data.cash_view;
  const [amount, setAmount] = useState(cash ? String(cash.opening) : "");
  const { saving, error, setError, run } = useSubmit(onDone);
  const submit = () => {
    // El efectivo inicial puede ser 0 (aún no tiene, pero quiere anotarlo desde hoy).
    const value = /^\s*0+([.,]0{1,2})?\s*$/.test(amount) || amount.trim() === "" ? 0 : parseAmount(amount);
    if (value === null) return setError("Escribe un monto válido, por ejemplo 40.");
    void run(() => send("cash", { enabled: true, openingAmount: value }, "PUT"), cash ? "Efectivo actualizado." : "Listo: ya puedes anotar tu efectivo.");
  };
  return (
    <Sheet
      visible
      title={cash ? "Tu efectivo" : "¿Tienes dinero en efectivo?"}
      subtitle={cash ? "Corrige con cuánto efectivo empezaste o deja de usarlo." : "Anota también lo que tienes en la billetera o en casa. Tu cuenta del banco no cambia."}
      busy={saving}
      onClose={onClose}
    >
      <Field label={cash ? "Efectivo con el que empezaste" : "¿Cuánto efectivo tienes hoy?"}>
        <MoneyBox value={amount} onChange={setAmount} autoFocus />
      </Field>
      <Note>Desde hoy, al anotar un gasto o un ingreso eliges si fue con tu cuenta del banco o en efectivo. El interés del banco no cuenta el efectivo.</Note>
      <FormError text={error} />
      <PrimaryButton label={cash ? "Guardar" : "Empezar a usar efectivo"} busy={saving} onPress={submit} />
      {cash ? <GhostButton label="Dejar de usar efectivo" onPress={() => void run(() => send("cash", { enabled: false }, "PUT"), "Dejaste de usar efectivo.")} /> : null}
    </Sheet>
  );
}

function FundIncomeForm({ data, send, onClose, onDone }: Props) {
  const [sources] = useState(() => data.soma_fund_view?.sources ?? []);
  const [amounts, setAmounts] = useState(() => fullAmounts(sources));
  const [review, setReview] = useState(false);
  const [id] = useState(requestId);
  const { saving, error, setError, run } = useSubmit(onDone);
  const { parts, total, errors, error: warning, valid } = withdrawal(sources, amounts, data.soma_fund_view?.total ?? 0);
  const summary = (
    <View style={{ padding: 16, borderRadius: 16, backgroundColor: "#E5F2E7", gap: 4 }}>
      <Text style={ui.label}>Total a retirar</Text>
      <Text style={[ui.amount, { fontSize: 28, lineHeight: 34 }]}>{total === null ? "—" : money(total)}</Text>
    </View>
  );
  return (
    <Sheet visible title={review ? "Confirmar ingreso" : "Pasar a mi cuenta bancaria"} busy={saving}
      pageKey={review ? "review" : "edit"} onClose={onClose} pinned={<View style={{ paddingHorizontal: 20 }}>{summary}</View>}>
      {review ? (
        <>
          <Note>Se registrará un solo ingreso en tu cuenta bancaria personal. El total bajo gestión se mantiene.</Note>
          {parts.map(part => (
            <View key={part.groupId} style={{ flexDirection: "row", gap: 10 }}>
              <Text style={[ui.text, { flex: 1 }]}>{sources.find(s => s.id === part.groupId)?.name}</Text>
              <Text style={ui.amount}>{money(part.amount)}</Text>
            </View>
          ))}
          <PrimaryButton label={total ? `Confirmar ingreso de ${money(total)}` : "Confirmar ingreso"} busy={saving} disabled={!valid}
            onPress={() => void run(() => send("fund/income", { parts, amount: total, requestId: id }), "Ingreso registrado en tu cuenta bancaria.")} />
          <GhostButton label="Editar montos" disabled={saving} onPress={() => { setReview(false); setError(""); }} />
        </>
      ) : (
        <>
          <Text style={ui.small}>Puedes cambiar cada monto. Escribe 0 para excluir un grupo.</Text>
          {sources.map(source => (
            <Field key={source.id} label={source.name} hint={`Disponible ${money(source.available)}`} error={errors[source.id]}>
              <MoneyBox value={amounts[source.id]} selectTextOnFocus label={`Retiro de ${source.name}`}
                invalid={!!errors[source.id]} onChange={text => setAmounts(current => ({ ...current, [source.id]: text }))} />
            </Field>
          ))}
          <PrimaryButton label="Revisar ingreso" disabled={!valid} onPress={() => setReview(true)} />
          <GhostButton label="Usar todo el disponible" onPress={() => setAmounts(fullAmounts(sources))} />
        </>
      )}
      <FormError text={warning || error} />
    </Sheet>
  );
}

function CashTransferForm({ data, today, send, onClose, onDone, onSwitch }: Props) {
  const cash = data.cash_view;
  const [direction, setDirection] = useState<"withdraw" | "deposit">("withdraw");
  const [amount, setAmount] = useState("");
  const [occurredOn, setOccurredOn] = useState(today);
  // Un id por intento: si la respuesta no llega y se reintenta, el servidor no lo duplica.
  const [id] = useState(requestId);
  const { saving, error, setError, run } = useSubmit(onDone);
  const withdraw = direction === "withdraw";
  const submit = () => {
    const value = parseAmount(amount);
    if (value === null) return setError("Escribe un monto válido, por ejemplo 20.");
    void run(() => send("cash/transfers", { direction, amount: value, occurredOn, requestId: id }), withdraw ? "Retiro anotado." : "Depósito anotado.");
  };
  return (
    <Sheet visible title="Retirar o depositar" subtitle="Mueve dinero entre tu cuenta del banco y tu efectivo. Tu dinero propio no cambia." busy={saving} onClose={onClose}>
      <Segmented value={direction} onChange={setDirection} options={[{ value: "withdraw", label: "Retiré del banco" }, { value: "deposit", label: "Deposité efectivo" }]} />
      <Note>{withdraw ? `Sale de tu cuenta del banco (${money(cash?.bank ?? 0)}) y entra a tu efectivo.` : `Sale de tu efectivo (${money(cash?.cash ?? 0)}) y entra a tu cuenta del banco.`}</Note>
      <Field label="¿Cuánto?">
        <MoneyBox value={amount} onChange={setAmount} autoFocus />
      </Field>
      <Field label="Fecha">
        <DateField value={occurredOn} onChange={setOccurredOn} today={today} max={today} />
      </Field>
      <FormError text={error} />
      <PrimaryButton label={withdraw ? "Anotar retiro" : "Anotar depósito"} busy={saving} onPress={submit} />
      {onSwitch ? <GhostButton label="Ajustar el efectivo inicial" onPress={() => onSwitch({ type: "cashSetup" })} /> : null}
    </Sheet>
  );
}

// ------------------------------------------------------------------ planificación
type Repeat = "one_time" | "weekly" | "monthly" | "yearly";
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Lo que se repite (arriendo, celular, cuotas) es un pago por realizar; lo de una vez, una planificación. */
function PlanForm({ dialog, data, today, send, onClose, onDone, initialKind, plan }: Props & { initialKind: Kind; plan?: Plan }) {
  const [kind, setKind] = useState<Kind>(plan?.kind ?? initialKind);
  const [goal, setGoal] = useState(dialog.type === "plan" && !!dialog.savingGoal);
  const first = dialog.type === "plan" && dialog.month && dialog.month > today.slice(0, 7) ? dialog.month + "-01" : today;
  const [targetOn, setTargetOn] = useState(dialog.type === "plan" && dialog.month ? first : "");
  const [initial, setInitial] = useState("");
  const [repeat, setRepeat] = useState<Repeat>("one_time");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [amount, setAmount] = useState(plan ? String(Number(plan.amount)) : "");
  const [plannedOn, setPlannedOn] = useState(plan ? dateOnly(plan.planned_on) : first);
  const [categoryId, setCategoryId] = useState(plan?.category_id ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const { saving, error, setError, run } = useSubmit(onDone);
  const income = kind === "income";
  const recurring = !goal && !plan && repeat !== "one_time";
  const { dayOfMonth, dayOfWeek } = dayParts(plannedOn);
  const repeatHint =
    repeat === "weekly" ? `Cada ${WEEKDAYS[dayOfWeek]}.` : repeat === "monthly" ? `El día ${dayOfMonth} de cada mes.` : repeat === "yearly" ? `Cada ${longDay(plannedOn).replace(/ de \d{4}$/, "")}.` : undefined;
  const reserve = goal && initial.trim() ? parseAmount(initial) : parseAmount(amount);
  const free = data.goals?.free;
  const after = free == null || !reserve ? null : (Math.round(free * 100) + Math.round(Number(plan?.amount ?? 0) * 100) - Math.round(reserve * 100)) / 100;
  const submit = () => {
    const value = parseAmount(amount);
    if (!description.trim()) return setError("Escribe qué es.");
    if (value === null) return setError("Escribe un monto válido, por ejemplo 12.50.");
    if (goal) {
      if (!reserve || reserve > value) return setError("Indica cuánto apartar hoy, hasta el monto de la meta.");
      if (description.trim().length > 80) return setError("Usa un nombre de hasta 80 caracteres.");
      if (after != null && after < 0) return setError("El apartado supera tu dinero libre. Reduce el aporte inicial.");
      return void run(() => send("goals", { name: description.trim(), targetAmount: value, targetOn: targetOn || undefined, initialAmount: reserve }), "Meta creada y dinero apartado.");
    }
    if (recurring) {
      return void run(
        () => send("obligations", { kind, frequency: repeat, description: description.trim(), amount: value, dueOn: plannedOn, dayOfMonth: repeat === "weekly" ? undefined : dayOfMonth, dayOfWeek: repeat === "weekly" ? dayOfWeek : undefined, categoryId: categoryId || undefined }),
        income ? "Ingreso recurrente agregado." : "Pago agregado.",
      );
    }
    const body = { kind, description: description.trim(), amount: value, plannedOn, categoryId: categoryId || undefined, notes: notes.trim() || undefined };
    void run(() => (plan ? send(`plans/${plan.id}`, body, "PUT") : send("plans", body)), plan ? "Cambios guardados." : "Agregado a tus planes.");
  };
  return (
    <Sheet
      visible
      title={plan ? "Editar pendiente" : "Agregar a la agenda"}
      subtitle={goal ? "El ahorro sigue en tu cuenta y queda separado para esta meta." : income ? "El dinero queda libre cuando confirmes que lo recibiste." : "El monto se aparta hoy. Al pagar, se registra una sola salida del banco."}
      busy={saving}
      onClose={onClose}
    >
      {!plan ? <Segmented<Kind | "goal"> value={goal ? "goal" : kind} onChange={(next) => {
        setGoal(next === "goal");
        setKind(next === "income" ? "income" : "expense");
        setCategoryId("");
      }} options={[{ value: "expense", label: "Deuda" }, { value: "goal", label: "Meta" }, { value: "income", label: "Ingreso" }]} /> : null}
      <Field label="¿Cuánto?">
        <MoneyBox value={amount} onChange={setAmount} />
      </Field>
      {goal && <Field label="Apartar hoy" hint="Déjalo vacío para apartar el monto completo.">
        <MoneyBox value={initial} onChange={setInitial} />
      </Field>}
      {!income && after != null && <Text style={after < 0 ? ui.fine : ui.label}>{after < 0 ? "Faltaría cubrir" : "Te quedarían libres"} {money(Math.abs(after))}</Text>}
      <Field label={goal ? "¿Para qué ahorras?" : "¿Qué es?"}>
        <TextBox value={description} onChangeText={setDescription} placeholder={goal ? "Ej.: Viaje" : income ? "Ej.: Décimo tercero" : "Ej.: Matrícula del colegio"} maxLength={goal ? 80 : 255} accessibilityLabel="Concepto" />
        <DescriptionChips items={goal ? GOAL_IDEAS : data.descriptions} typed={description} onPick={setDescription} />
      </Field>
      {goal ? <Field label="Fecha de la meta (opcional)">
        <DateField value={targetOn} onChange={setTargetOn} today={today} min={today} optional />
      </Field> : <>
      <Field label={income ? "¿Cuándo llega?" : recurring ? "Primer pago" : "¿Cuándo pagas?"}>
        <DateField value={plannedOn} onChange={setPlannedOn} today={today} />
      </Field>
      {!plan ? (
        <Field label="¿Se repite?" hint={recurring ? `${repeatHint} Confirmas cada fecha por separado.${income ? "" : " Se aparta una cuota a la vez."}` : undefined}>
          <Chips
            items={[{ key: "one_time", label: "Una vez" }, { key: "weekly", label: "Cada semana" }, { key: "monthly", label: "Cada mes" }, { key: "yearly", label: "Cada año" }]}
            selected={repeat}
            onPick={(key) => setRepeat(key as Repeat)}
          />
        </Field>
      ) : null}
      <CategoryChips data={data} kind={kind} value={categoryId} onChange={setCategoryId} />
      {!recurring ? (
        <Field label="Nota (opcional)">
          <TextBox value={notes} onChangeText={setNotes} multiline maxLength={2000} accessibilityLabel="Nota" />
        </Field>
      ) : null}
      {!income && <Note>Te avisaremos cuando toque pagar.</Note>}
      </>}
      <FormError text={error} />
      <PrimaryButton label={plan ? "Guardar cambios" : goal ? "Crear meta y apartar" : income ? "Guardar ingreso previsto" : "Guardar deuda"} busy={saving} onPress={submit} />
    </Sheet>
  );
}

function DebtPaymentForm({ today, send, onClose, onDone, debt }: Props & { debt: Plan | Obligation }) {
  const [amount, setAmount] = useState("");
  const [occurredOn, setOccurredOn] = useState(today);
  const { saving, error, setError, run } = useSubmit(onDone);
  const pending = Number(debt.amount);
  const value = parseAmount(amount);
  const left = (Math.round(pending * 100) - Math.round((value ?? 0) * 100)) / 100;
  const recurring = "due_on" in debt && debt.frequency !== "one_time";
  const submit = () => {
    if (!value || left < 0) return setError("Ingresa un importe entre $0,01 y " + money(pending) + ".");
    if (debt.partial_paid == null) return setError("Actualiza la agenda antes de registrar un abono.");
    const body = { amount: value, occurredOn, expectedPending: pending };
    void run(() => "due_on" in debt
      ? send(`obligations/${debt.id}/confirm`, { ...body, dueOn: dateOnly(debt.due_on) })
      : send(`plans/${debt.id}/complete`, body),
      left ? `Abono registrado. Quedan ${money(left)}.` : recurring ? "Cuota pagada." : "Deuda pagada.");
  };
  return (
    <Sheet visible title="Registrar pago" subtitle={debt.description} busy={saving} onClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={ui.small}>{recurring ? "Pendiente de esta cuota" : "Pendiente"}</Text>
          <Text style={ui.amount}>{money(pending)}</Text>
        </View>
        <GhostButton label="Pagar todo" onPress={() => { setError(""); setAmount(pending.toFixed(2)); }} />
      </View>
      <Field label="¿Cuánto pagaste?">
        <MoneyBox value={amount} onChange={(v) => { setAmount(v); setError(""); }} />
      </Field>
      {value != null && (left < 0 ? <Text style={ui.fine}>El pago supera el saldo pendiente.</Text> :
        <Text style={ui.label}>{left ? `Quedarán por pagar ${money(left)}` : recurring ? "Cuota cubierta. Se reservará la siguiente." : "Con este pago saldas la deuda."}</Text>)}
      <Field label="Fecha del pago">
        <DateField value={occurredOn} onChange={setOccurredOn} today={today} max={today} />
      </Field>
      <Note>El pago sale del banco y libera el mismo importe de la reserva.</Note>
      <FormError text={error} />
      <PrimaryButton label={left === 0 ? "Registrar pago total" : "Registrar abono"} busy={saving} onPress={submit} />
    </Sheet>
  );
}

/** Al cumplir un plan SÍ se registra el movimiento real. */
function CompletePlanForm({ today, send, onClose, onDone, plan }: Props & { plan: Plan }) {
  const planned = dateOnly(plan.planned_on);
  const [amount, setAmount] = useState(String(Number(plan.amount)));
  const [occurredOn, setOccurredOn] = useState(planned < today ? planned : today);
  const { saving, error, setError, run } = useSubmit(onDone);
  const income = plan.kind === "income";
  const submit = () => {
    const value = parseAmount(amount);
    if (value === null) return setError("Escribe un monto válido, por ejemplo 12.50.");
    void run(() => send(`plans/${plan.id}/complete`, { amount: value, occurredOn }), income ? "Ingreso registrado." : "Gasto registrado.");
  };
  return (
    <Sheet visible title={income ? "¿Ya lo recibiste?" : "¿Ya lo pagaste?"} subtitle={`${plan.description} · planificado ${money(Number(plan.amount))}`} busy={saving} onClose={onClose}>
      <Field label={income ? "¿Cuánto recibiste?" : "¿Cuánto pagaste?"}>
        <MoneyBox value={amount} onChange={setAmount} />
      </Field>
      <Field label="¿Qué día?">
        <DateField value={occurredOn} onChange={setOccurredOn} today={today} max={today} />
      </Field>
      <Note>{income ? "Se suma a tu saldo y queda en tus movimientos." : "Se resta de tu saldo y queda en tus movimientos."} Confírmalo solo si ya pasó.</Note>
      <FormError text={error} />
      <PrimaryButton label={income ? "Sí, ya lo recibí" : "Sí, ya lo pagué"} busy={saving} onPress={submit} />
    </Sheet>
  );
}

// ------------------------------------------------------------------ metas
const GOAL_IDEAS = ["Navidad", "Útiles escolares", "Emergencias", "Viaje", "Arreglo de la casa"];

function GoalForm({ today, send, onClose, onDone, goal }: Props & { goal: Goal }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? String(Number(goal.target_amount)) : "");
  const [targetOn, setTargetOn] = useState(goal?.target_on ? dateOnly(goal.target_on) : "");
  const { saving, error, setError, run } = useSubmit(onDone);
  const submit = () => {
    const value = parseAmount(target);
    if (!name.trim()) return setError("Escribe para qué estás ahorrando.");
    if (value === null) return setError("Escribe cuánto necesitas, por ejemplo 300.");
    const body = { name: name.trim(), targetAmount: value, targetOn: targetOn || undefined };
    void run(() => send(`goals/${goal.id}`, body, "PUT"), "Meta actualizada.");
  };
  return (
    <Sheet visible title="Editar meta" subtitle="Lo que apartes sigue en tu cuenta y ganando interés; solo queda reservado para esto." busy={saving} onClose={onClose}>
      <Field label="¿Para qué estás ahorrando?">
        <TextBox value={name} onChangeText={setName} placeholder="Ej.: Útiles escolares" maxLength={80} accessibilityLabel="Nombre de la meta" />
      </Field>
      <Field label="¿Cuánto necesitas?">
        <MoneyBox value={target} onChange={setTarget} />
      </Field>
      <Field label="¿Para cuándo? (opcional)" hint="Con fecha te decimos cuánto apartar cada mes.">
        <DateField value={targetOn} onChange={setTargetOn} today={today} min={today} optional />
      </Field>
      <FormError text={error} />
      <PrimaryButton label="Guardar" busy={saving} onPress={submit} />
    </Sheet>
  );
}

function GoalDebtForm({ data, goal, today, send, onClose, onDone }: Props & { goal: Goal }) {
  const target = Number(goal.target_amount);
  const saved = goal.plan.saved;
  const matches = (data.plans ?? []).filter(p =>
    p.status === "planned" && p.kind === "expense" && Number(p.amount) === target);
  const [choice, choose] = useState(matches.length ? "" : "new");
  const [due, setDue] = useState(goal.target_on ? dateOnly(goal.target_on) : today);
  const { saving, error, run, setError } = useSubmit(onDone);
  const existing = matches.find(p => p.id === choice);
  const after = (Math.round((data.goals?.free ?? 0) * 100) + Math.round(saved * 100)
    - (existing ? 0 : Math.round(target * 100))) / 100;
  const submit = () => {
    if (!choice || (choice !== "new" && !existing)) return setError("Elige una deuda o crea una nueva.");
    void run(() => send(`goals/${goal.id}/debt`, {
      dueOn: existing ? dateOnly(existing.planned_on) : due, expectedTarget: target, expectedSaved: saved, planId: existing?.id,
    }), existing ? "Meta unificada con el pago pendiente." : "Deuda creada en la agenda.");
  };
  return (
    <Sheet visible title="Convertir en deuda" subtitle={goal.name} busy={saving} onClose={onClose}>
      <Text style={ui.amount}>{money(target)}</Text>
      <Text style={ui.text}>Ya apartaste {money(saved)}. Al convertir la meta se conserva su historial y no se registra ningún pago.</Text>
      {matches.length > 0 && <Field label="¿Ya está en tu agenda?" hint="Hay pagos pendientes por el mismo importe. Elige uno para evitar repetirlo.">
        <Chips items={[...matches.map(p => ({ key: p.id, label: p.description + " · " + longDay(dateOnly(p.planned_on), today) })),
          { key: "new", label: "Es otra deuda" }]} selected={choice} onPick={key => { choose(key); setError(""); }} />
      </Field>}
      {choice === "new" && <Field label="¿Cuándo vence?">
        <DateField value={due} onChange={setDue} today={today} />
      </Field>}
      {choice ? <View style={{ gap: 8 }}>
        <Text style={ui.small}>{existing ? "Se mantiene el pago existente y se libera la reserva duplicada." :
          "Se reserva el importe de la deuda en lugar del ahorro. Podrás pagarla en varios abonos."}</Text>
        <Text style={after < 0 ? ui.fine : ui.label}>{after < 0 ? "Faltaría cubrir" : "Te quedarían libres"} {money(Math.abs(after))}</Text>
      </View> : null}
      <FormError text={error} />
      <PrimaryButton label={existing ? "Unificar con esta deuda" : "Convertir en deuda"} busy={saving} onPress={submit} />
    </Sheet>
  );
}

function GoalMoveForm({ data, send, onClose, onDone, goal, kind }: Props & { goal: Goal; kind: "deposit" | "withdrawal" }) {
  const deposit = kind === "deposit";
  const free = Math.max(data.goals?.free ?? 0, 0);
  const suggested = deposit ? Math.min(goal.plan.perMonth ?? goal.plan.remaining, free) : goal.plan.saved;
  const [amount, setAmount] = useState(suggested > 0 ? String(suggested) : "");
  const [note, setNote] = useState("");
  const { saving, error, setError, run } = useSubmit(onDone);
  const submit = () => {
    const value = parseAmount(amount);
    if (value === null) return setError("Escribe un monto válido, por ejemplo 20.");
    void run(() => send(`goals/${goal.id}/movements`, { kind, amount: value, note: note.trim() || undefined }), deposit ? "Dinero apartado." : "Dinero liberado.");
  };
  return (
    <Sheet
      visible
      title={deposit ? `Apartar para ${goal.name}` : `Sacar de ${goal.name}`}
      subtitle={deposit ? `Tienes ${money(free)} libres. El dinero no sale de tu cuenta: queda reservado.` : `Tiene ${money(goal.plan.saved)} apartados. Lo que saques vuelve a quedar libre.`}
      busy={saving}
      onClose={onClose}
    >
      <Field label="¿Cuánto?" hint={deposit && goal.plan.perMonth ? `Para llegar a tiempo, aparta ${money(goal.plan.perMonth)} al mes.` : undefined}>
        <MoneyBox value={amount} onChange={setAmount} autoFocus />
      </Field>
      <Field label="Nota (opcional)">
        <TextBox value={note} onChangeText={setNote} maxLength={255} placeholder={deposit ? "Ej.: De la quincena" : "Ej.: Compré los útiles"} accessibilityLabel="Nota" />
      </Field>
      {!deposit ? <Note>Cuando gastes ese dinero, regístralo como un gasto.</Note> : null}
      <FormError text={error} />
      <PrimaryButton label={deposit ? "Apartar" : "Sacar"} busy={saving} onPress={submit} />
    </Sheet>
  );
}

// ------------------------------------------------------------------ préstamos que diste
function LoanForm({ today, send, onClose, onDone }: Props) {
  const [borrowerName, setBorrowerName] = useState("");
  const [amount, setAmount] = useState("");
  const [lentOn, setLentOn] = useState(today);
  const [reminderOn, setReminderOn] = useState("");
  const [description, setDescription] = useState("");
  const { saving, error, setError, run } = useSubmit(onDone);
  const submit = () => {
    const value = parseAmount(amount);
    if (!borrowerName.trim()) return setError("Escribe a quién le prestaste.");
    if (value === null) return setError("Escribe un monto válido, por ejemplo 50.");
    void run(() => send("loans", { borrowerName: borrowerName.trim(), amount: value, lentOn, reminderOn: reminderOn || undefined, description: description.trim() || undefined }), "Préstamo registrado.");
  };
  return (
    <Sheet visible title="Le presté dinero a alguien" subtitle="Sale de tu saldo hoy y vuelve con cada abono." busy={saving} onClose={onClose}>
      <Field label="¿A quién?">
        <TextBox value={borrowerName} onChangeText={setBorrowerName} maxLength={120} placeholder="Nombre de la persona" accessibilityLabel="A quién le prestaste" />
      </Field>
      <Field label="¿Cuánto?">
        <MoneyBox value={amount} onChange={setAmount} />
      </Field>
      <Field label="¿Qué día se lo diste?">
        <DateField value={lentOn} onChange={setLentOn} today={today} max={today} />
      </Field>
      <Field label="Para qué (opcional)">
        <TextBox value={description} onChangeText={setDescription} maxLength={255} accessibilityLabel="Concepto" />
      </Field>
      <Field label="Recordarme cobrar desde (opcional)">
        <DateField value={reminderOn} onChange={setReminderOn} today={today} optional />
      </Field>
      <FormError text={error} />
      <PrimaryButton label="Guardar préstamo" busy={saving} onPress={submit} />
    </Sheet>
  );
}

function LoanPaymentForm({ today, send, onClose, onDone, loan }: Props & { loan: PersonalLoan }) {
  const outstanding = Number(loan.outstanding_amount);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [notes, setNotes] = useState("");
  // Clave de idempotencia: un doble toque o un reintento no registra el abono dos veces.
  const [key] = useState(() => requestId());
  const { saving, error, setError, run } = useSubmit(onDone);
  const submit = () => {
    const value = parseAmount(amount);
    if (value === null || value > outstanding) return setError(`Escribe un abono de hasta ${money(outstanding)}.`);
    void run(() => send(`loans/${loan.id}/payments`, { amount: value, paidOn, notes: notes.trim() || undefined, requestId: key }), "Abono registrado.");
  };
  return (
    <Sheet visible title="Me devolvieron dinero" subtitle={`${loan.borrower_name} · te debe ${money(outstanding)}`} busy={saving} onClose={onClose}>
      <Field label="¿Cuánto te devolvió?">
        <MoneyBox value={amount} onChange={setAmount} autoFocus />
        <Chips items={[{ key: String(outstanding), label: `Todo: ${money(outstanding)}` }]} onPick={setAmount} />
      </Field>
      <Field label="¿Qué día?">
        <DateField value={paidOn} onChange={setPaidOn} today={today} max={today} />
      </Field>
      <Field label="Nota (opcional)">
        <TextBox value={notes} onChangeText={setNotes} maxLength={500} accessibilityLabel="Nota" />
      </Field>
      <FormError text={error} />
      <PrimaryButton label="Registrar abono" busy={saving} onPress={submit} />
    </Sheet>
  );
}

// ------------------------------------------------------------------ posponer y confirmar
function PostponeForm({ send, onClose, onDone, title, subtitle, path }: Props & { title: string; subtitle: string; path: string }) {
  const [days, setDays] = useState("3");
  const { saving, error, setError, run } = useSubmit(onDone);
  const submit = () => {
    const n = Number(days);
    if (!Number.isInteger(n) || n < 1 || n > 365) return setError("Elige de 1 a 365 días.");
    void run(() => send(path, { days: n }), "Te lo recordamos más tarde.");
  };
  return (
    <Sheet visible title={title} subtitle={subtitle} busy={saving} onClose={onClose}>
      <Field label="¿Dentro de cuántos días?">
        <Chips items={["1", "3", "7", "15", "30"].map((d) => ({ key: d, label: d === "1" ? "1 día" : `${d} días` }))} selected={days} onPick={setDays} />
      </Field>
      <FormError text={error} />
      <PrimaryButton label="Recordarme después" busy={saving} onPress={submit} />
    </Sheet>
  );
}

// ------------------------------------------------------------------ grupos que administra
type AvailableGroup = { id: string; name: string; linked: boolean };

/** Como GroupsDialog de la web: la caja de un grupo que administra se suma a su total. */
function GroupsForm({ data, send, get, onClose, onDone, onSwitch }: Props) {
  const [available, setAvailable] = useState<AvailableGroup[] | null>(null);
  const [picked, setPicked] = useState("");
  const { saving, error, setError, run } = useSubmit(onDone);
  useEffect(() => {
    let alive = true;
    get("groups")
      .then((rows) => alive && setAvailable(Array.isArray(rows) ? (rows as AvailableGroup[]) : []))
      .catch(() => alive && setAvailable([]));
    return () => {
      alive = false;
    };
  }, [get]);
  const linkable = (available ?? []).filter((g) => !g.linked);
  const submit = () => {
    if (!picked) return setError("Elige un grupo.");
    void run(() => send("groups", { groupId: picked }), "Grupo sumado a tu total.");
  };
  return (
    <Sheet visible title="Grupos que administras" subtitle="Su caja se suma a tu total bajo gestión, separada de tu dinero personal." busy={saving} onClose={onClose}>
      {data.linked_groups.length ? (
        <View style={{ gap: 8 }}>
          {data.linked_groups.map((g) => (
            <View key={g.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#F6F5F0", borderRadius: 16, padding: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: "#13251A" }}>{g.name}</Text>
                <Text style={{ fontSize: 13, color: "#5B6B60" }}>Caja {money(Number(g.capital_available) || 0)}</Text>
              </View>
              <GhostButton label="Quitar" onPress={() => onSwitch?.({ type: "unlinkGroup", group: { id: g.id, name: g.name } })} disabled={saving} />
            </View>
          ))}
        </View>
      ) : (
        <Note>Todavía no sumas ningún grupo.</Note>
      )}
      {available === null ? (
        <Note>Buscando tus grupos…</Note>
      ) : linkable.length ? (
        <>
          <Field label="Sumar un grupo">
            <Chips items={linkable.map((g) => ({ key: g.id, label: g.name }))} selected={picked} onPick={(id) => setPicked(id === picked ? "" : id)} />
          </Field>
          <FormError text={error} />
          <PrimaryButton label="Sumar a mi total" busy={saving} disabled={!picked} onPress={submit} />
        </>
      ) : (
        <Note>{data.linked_groups.length ? "No administras otro grupo para sumar." : "Solo se puede sumar un grupo del que eres administrador, y cada grupo se suma a una sola persona."}</Note>
      )}
    </Sheet>
  );
}

function ConfirmForm({ dialog, send, onClose, onDone, today }: Props) {
  const { saving, error, run } = useSubmit(onDone);
  let copy: { title: string; subject: string; detail?: string; text: string; button: string; danger?: boolean; go: () => Promise<unknown>; done: string };
  if (dialog.type === "void") {
    const t = dialog.transaction;
    copy = {
      title: "¿Eliminar movimiento?",
      subject: t.description,
      detail: `${t.kind === "income" ? "Ingreso" : "Gasto"} · ${longDay(dateOnly(t.occurred_on), today)}`,
      text: reversalEffect(t),
      button: "Sí, eliminar", danger: true, go: () => send(`transactions/${t.id}/void`, {}), done: "Movimiento eliminado. Saldo actualizado.",
    };
  } else if (dialog.type === "confirmObligation") {
    const o = dialog.obligation;
    const income = o.kind === "income";
    copy = { title: income ? "¿Ya lo recibiste?" : "¿Ya pagaste esto?", subject: o.description, detail: "Vence el " + longDay(dateOnly(o.due_on), today), text: `Hoy se ${income ? "sumarán" : "restarán"} ${money(Number(o.amount))} ${income ? "a" : "de"} tu saldo bancario.`, button: income ? "Sí, ya lo recibí" : "Sí, ya pagué", go: () => send(`obligations/${o.id}/confirm`, { dueOn: dateOnly(o.due_on) }), done: "Movimiento confirmado." };
  } else if (dialog.type === "deleteObligation") {
    const o = dialog.obligation;
    copy = { title: o.frequency === "one_time" ? "¿Quitar pendiente?" : "¿Detener la serie?", subject: o.description, detail: money(Number(o.amount)) + " · " + longDay(dateOnly(o.due_on), today), text: o.frequency === "one_time" ? "Se quitará este vencimiento. Se conserva el historial." : "Se quitarán este vencimiento y todas sus repeticiones futuras. Se conserva el historial.", button: "Sí, quitar", danger: true, go: () => send(`obligations/${o.id}/deactivate`, { dueOn: dateOnly(o.due_on) }), done: "Pendiente quitado." };
  } else if (dialog.type === "cancelPlan") {
    const p = dialog.plan;
    copy = { title: "¿Cancelar este plan?", subject: p.description, detail: money(Number(p.amount)) + " · " + longDay(dateOnly(p.planned_on), today), text: Number(p.partial_paid) > 0 ? "Se libera el saldo pendiente. Los abonos ya realizados se conservan." : "Tu saldo bancario no cambia.", button: "Sí, cancelarlo", danger: true, go: () => send(`plans/${p.id}/cancel`, {}), done: "Plan cancelado." };
  } else if (dialog.type === "unlinkGroup") {
    const g = dialog.group;
    copy = { title: "¿Desvincular grupo?", subject: g.name, text: "Solo se quitará la caja del grupo. Los abonos y pagos de gestión que ya recibiste se conservan.", button: "Sí, quitarlo", danger: true, go: () => send(`groups/${g.id}/unlink`, {}), done: "Grupo quitado de tu total." };
  } else if (dialog.type === "archiveGoal") {
    const g = dialog.goal;
    copy = { title: "¿Archivar meta?", subject: g.name, text: g.plan.saved > 0 ? `Los ${money(g.plan.saved)} apartados vuelven a quedar libres.` : "Deja de aparecer en tus metas.", button: "Sí, archivarla", danger: true, go: () => send(`goals/${g.id}/archive`, {}), done: "Meta archivada." };
  } else {
    return null;
  }
  return (
    <Sheet visible title={copy.title} busy={saving} onClose={onClose}>
      <View style={{ gap: 4 }}>
        <Text style={ui.label}>{copy.subject}</Text>
        {copy.detail && <Text style={ui.text}>{copy.detail}</Text>}
      </View>
      <View style={ui.divider} />
      <View style={{ gap: 6 }}>
        <Text style={ui.label}>{copy.text}</Text>
        {dialog.type === "void" && <Text style={ui.small}>Se conserva el registro de la anulación.</Text>}
      </View>
      <FormError text={error} />
      <View style={{ gap: 4 }}>
        <PrimaryButton label={copy.button} tone={copy.danger ? "danger" : "forest"} busy={saving} onPress={() => void run(copy.go, copy.done)} />
        <GhostButton label="No, volver" onPress={onClose} disabled={saving} />
      </View>
    </Sheet>
  );
}
