import { ExpensePicker } from "./ExpensePicker";
import { PurchaseRow } from "./PurchaseRow";
import { Choice } from "./Browse";
import { Amount, CashBars } from "./MoneyRows";
import { BusinessInput } from "./BusinessInput";
import { CashFlow } from "./CashFlow";
import { cashRange, type Selection } from "./cashRange";
import { Details } from "./Details";
import { palette } from "./panelIdentity";
import { brand, space, radius, typography, control } from "../brand";

import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, useMemo, useRef } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { Bar, Card, Eyebrow, s, Hero, BigMoney } from "../member/ui";
import {
  Sheet,
  PrimaryButton,
  GhostButton,
  Field,
  DateField,
  FormError,
  Segmented,
} from "../member/finance/kit";
import { cashEntry } from "./cashEntry";
import { useMovementDraft } from "../updateAccess";
import { money, type Workshop } from "./model";
import { paymentLabel } from "./orders";

import {
  receivables,
  forecast,
  kinds,
  monthlyExpenses,
  unlinkedExpenses,
  payableExtras,
  type Kind,
  type Book,
  type Bill,
} from "./cash";

type Props = {
  showSummary: () => void;
  bills?: boolean;
  book: Book;
  data: Workshop;
  session: Session;
  reload: () => Promise<void>;
  orders: () => void;
  openOrder: (order: Workshop["orders"][number]) => void;
  buy: () => void;
};
type Action = { kind: Kind; bill?: Bill; month?: string };
const date = (day: string) => day.split("-").reverse().join("/");
const everyday = {
  expense: {
    title: "Pagué un gasto",
    hint: "Pagaste el alquiler del local o una reparación.",
    icon: "receipt-outline",
    effect: "Sale dinero de Caja y baja la ganancia del mes.",
    question: "¿Qué pagaste?",
    example: "Ej. Alquiler de diciembre",
    amount: "¿Cuánto pagaste?",
    button: "Guardar gasto",
  },
  bill: {
    title: "Tengo un gasto por pagar",
    hint: "Repararon el horno y pagarás después.",
    icon: "calendar-outline",
    effect: "El gasto cuenta este mes. El dinero saldrá de Caja cuando anotes el pago en Cuentas.",
    question: "¿Qué debes y a quién?",
    example: "Ej. Reparación del horno · Luis",
    amount: "¿Cuánto debes?",
    button: "Guardar deuda",
  },
  deposit: {
    title: "Puse dinero mío",
    hint: "Por ejemplo, pusiste $20 para dar cambio.",
    icon: "arrow-down-circle-outline",
    effect: "Aumenta el dinero en Caja. Tu ganancia sigue igual.",
    question: "¿Para qué pusiste el dinero?",
    example: "Ej. Cambio para la feria",
    amount: "¿Cuánto pusiste?",
    button: "Añadir a Caja",
  },
  withdrawal: {
    title: "Saqué dinero para mí",
    hint: "Usaste dinero de Caja para tu casa.",
    icon: "wallet-outline",
    effect: "Baja el dinero en Caja. Tu ganancia sigue igual.",
    question: "¿Para qué sacaste el dinero?",
    example: "Ej. Compras de la casa",
    amount: "¿Cuánto sacaste?",
    button: "Guardar retiro",
  },
} as const;
const everydayKeys = Object.keys(everyday) as (keyof typeof everyday)[];

export function EntryForm({
  action,
  book,
  session,
  reload,
  close,
  available,
  extras: options = [],
}: { extras?: ReturnType<typeof payableExtras>; action: Action; close: () => void; available: number } & Pick<
  Props,
  "book" | "session" | "reload"
>) {
  const { kind, bill, month } = action;
  const [label, setLabel] = useState(bill?.label ?? month ?? "");
  const [amount, setAmount] = useState("");
  const [deadline, setDeadline] = useState(book.today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<number | undefined>(month ? 0 : undefined);
  const [sequence] = useState(book.entries.length + 1);
  const [extras] = useState(options);
  const [target, selectTarget] = useState("");
  const [expense, setExpense] = useState<Book["entries"][number] | null>();
  const linked = extras.find((item) => item.key === target);
  const choosing = kind === "expense" && extras.length > 0;
  const guide = kind === "close" || kind === "payment" ? undefined : everyday[kind];
  const personal = kind === "deposit" || kind === "withdrawal";
  const name = linked?.label ?? (label.trim() || (personal ? kinds[kind] : ""));
  const question = guide?.question ?? "Descripción";
  const amountQuestion = guide?.amount ?? "¿Cuánto pagaste?";
  useMovementDraft(true);
  const sending = useRef(false);
  const input = linked ? (linked.cents / 100).toFixed(2) : amount;
  const duplicate =
    kind === "expense" &&
    !linked &&
    extras.some((e) => e.cents === Math.round(Number(amount.replace(",", ".")) * 100));
  const draft = cashEntry(kind, input, book.balance, available, bill?.remaining, duplicate);
  const actionLabel = guide?.button ?? "Guardar pago";
  async function save(cents: number) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (linked && expense) {
        await api("business/link-expense", session, {
          sequence: expense.sequence,
          cents: expense.cents,
          quote: linked.key,
        });
      } else await api("business/cash", session, {
        sequence,
        kind,
        label: name.slice(0, 100),
        extraQuote: linked?.key,
        cents,
        bill: bill?.sequence,
        due: kind === "bill" ? deadline : undefined,
      });
      close();
      await reload();
    } catch (e) {
      setError((e as Error).message);
      sending.current = false;
      setBusy(false);
    }
  }
  const description = (
    <Field label={question}>
      <BusinessInput
        accessibilityLabel={question}
        placeholder={guide?.example}
        maxLength={100}
        value={label}
        editable={!busy}
        onChangeText={(text) => {
          setLabel(text);
          setError("");
        }}
      />
    </Field>
  );
  return (
    <Sheet
      visible
      title={guide?.title ?? (bill ? "Pagué una deuda" : kinds[kind])}
      subtitle={month ? undefined : "Hoy · " + date(book.today)}
      onClose={close}
      busy={busy}
    >
      {confirm === undefined && !month ? (
        <>
          {!linked && (!choosing || target === "general") && (
            <Text style={s.text}>
              {guide?.effect ??
                "El pago reduce lo que debes y el dinero en Caja. El gasto ya está registrado."}
            </Text>
          )}
          {personal && <Amount label="Ahora en Caja" value={book.balance} />}
          {choosing && (
            <Field label="¿Qué pagaste?">
              <Choice
                hint="Buscar pedido o cliente"
                items={[
                  { key: "general", label: "Un gasto general, como el alquiler" },
                  ...extras.map((item) => ({ key: item.key, label: item.label + " · " + money(item.cents) })),
                ]}
                selected={target}
                onPick={(key) => {
                  selectTarget(key);
                  setExpense(undefined);
                  setError("");
                }}
              />
              <Text style={s.small}>
                Si pagaste un adorno incluido en una torta, elige su pedido para evitar contar el gasto dos
                veces.
              </Text>
            </Field>
          )}
          {linked ? (
            <>
              <Text style={s.title}>{money(linked.cents)}</Text>
              <ExpensePicker book={book} cents={linked.cents} expense={expense ?? undefined} skipped={expense===null} select={(e) => {setExpense(e ?? null);setError("");}} cash />
              {expense ? <PrimaryButton busy={busy} label="Vincular sin volver a pagar" disabled={expense.cents > linked.cents} onPress={() => setConfirm(expense.cents)} /> :
                <Text style={s.small}>Registra un pago nuevo solo si aún no figura en Caja.</Text>}
            </>
          ) : (
            (!choosing || target === "general") && (
              <>
                {bill ? (
                  <Text style={s.label}>
                    {bill.supplier ?? bill.label} · Cuenta #{bill.sequence}
                    {"\n"}
                    {bill.item ? bill.item + " · " : ""}Pendiente {money(bill.remaining)}
                  </Text>
                ) : (
                  !personal && description
                )}
                <Field label={amountQuestion + " (USD)"}>
                  <BusinessInput
                    accessibilityLabel={amountQuestion}
                    placeholder="0.00"
                    selectTextOnFocus
                    currency
                    keyboardType="decimal-pad"
                    maxLength={12}
                    value={amount}
                    editable={!busy}
                    onChangeText={(text) => {
                      setAmount(text);
                      setError("");
                    }}
                  />
                </Field>
                {personal && (
                  <Details label={label.trim() || "Añadir nota (opcional)"}>{description}</Details>
                )}
                {bill && draft.outstanding !== 0 && (
                  <GhostButton
                    label={"Pagué todo · " + money(bill.remaining)}
                    onPress={() => setAmount((bill.remaining / 100).toFixed(2))}
                  />
                )}
                {kind === "bill" && (
                  <Field label="¿Cuándo vence el pago?">
                    <DateField today={book.today} value={deadline} onChange={setDeadline} />
                  </Field>
                )}
              </>
            )
          )}
          {!expense && (!choosing || !!target) && (
            <>
              {draft.cents !== undefined && (
                <>
                  {kind === "bill" ? (
                    <Amount label="Hoy quedan en Caja" value={draft.after} />
                  ) : (
                    <Amount label="Quedará en Caja" value={draft.after} />
                  )}
                  {draft.outstanding !== undefined &&
                    (draft.outstanding ? (
                      <Amount label="Quedará por pagar" value={draft.outstanding} />
                    ) : (
                      <Text style={s.label}>La cuenta quedará pagada.</Text>
                    ))}
                </>
              )}
              <Text style={s.small}>El registro es permanente. SOMA no mueve dinero en tu banco.</Text>
              <FormError text={draft.error || ""} />
              <PrimaryButton
                busy={busy}
                disabled={!name || !draft.cents}
                label={
                  (draft.review ? "Revisar movimiento" : actionLabel) +
                  (draft.cents ? " · " + money(draft.cents) : "")
                }
                onPress={() => {
                  if (!draft.cents || !name) return;
                  if (linked && expense === undefined && unlinkedExpenses(book).some(e => e.cents === linked.cents)) {
                    setError("Hay un gasto por este valor. Elige el gasto anterior o indica que es un pago nuevo.");
                    return;
                  }
                  if (draft.review) setConfirm(draft.cents);
                  else void save(draft.cents);
                }}
              />
            </>
          )}
        </>
      ) : (
        <>
          <Text style={s.title}>{bill?.supplier ?? name}</Text>
          {linked && !expense && (
            <Text style={s.text}>
              Este pago sale de Caja. El pedido ya incluye el costo y tu ganancia se mantiene.
            </Text>
          )}
          {expense ? (
            <Text style={s.text}>Vincular «{expense.label}» del {date(expense.day)} por {money(expense.cents)}. El saldo en Caja sigue igual y este gasto sale de los gastos generales.</Text>
          ) : month ? (
            <Text style={s.text}>
              Se guardará un resumen permanente de caja y resultado para este mes terminado. Solo puedes
              cerrarlo una vez.
            </Text>
          ) : (
            <>
              <Text style={s.title}>
                {bill ? "Abono · " : ""}
                {money(confirm!)}
              </Text>
              {bill && (
                <Text style={s.label}>
                  Cuenta #{bill.sequence} ·{" "}
                  {bill.remaining === confirm
                    ? "Quedará pagada"
                    : "Faltará pagar " + money(bill.remaining - confirm!)}
                </Text>
              )}
              <Text style={s.text}>
                {kind === "bill"
                  ? "Vence el " +
                    date(deadline) +
                    ". Cuenta como gasto ahora y se descontará de caja al pagar. Evita incluir costos ya registrados en un pedido."
                  : "Saldo de caja después del movimiento · " +
                    money(book.balance + (kind === "deposit" ? confirm! : -confirm!))}
              </Text>
              {!linked && kind === "expense" && extras.some((e) => e.cents === confirm) && (
                <Text style={s.fine}>
                  Hay un adicional por este importe. Si corresponde a ese pedido, vuelve y selecciónalo. Como
                  gasto general se descontará de la ganancia.
                </Text>
              )}
              {kind !== "deposit" && kind !== "bill" && confirm! > book.balance && (
                <FormError text="La caja quedará con saldo negativo. Comprueba los cobros y aportes." />
              )}
              {kind === "withdrawal" && confirm! > available && (
                <FormError text="El retiro compromete dinero previsto para compras o cuentas pendientes." />
              )}
              <Text style={s.small}>El registro es permanente. SOMA no mueve dinero en tu banco.</Text>
            </>
          )}
          <PrimaryButton
            label={expense ? "Confirmar vínculo" : month ? "Confirmar cierre" : bill ? "Confirmar abono" : "Confirmar movimiento"}
            busy={busy}
            onPress={() => void save(confirm ?? 0)}
          />
          <GhostButton
            label={month ? "Cancelar" : "Volver y ajustar"}
            onPress={
              month
                ? close
                : () => {
                    setError("");
                    setConfirm(undefined);
                  }
            }
            disabled={busy}
          />
        </>
      )}
      {!!error && <FormError text={error} />}
    </Sheet>
  );
}

export function CashPanel({ showSummary, bills, book, data, session, reload, orders, openOrder, buy }: Props) {
  const [tab, select] = useState<"flow" | "bills" | "plan">(bills ? "bills" : "flow");
  const [action, open] = useState<Action>();
  const [billLimit, moreBills] = useState(12);
  const [orderLimit, moreOrders] = useState(12);
  const current = book.today.slice(0, 7);
  const [selected, setSelected] = useState<Selection>();
  const selection = useMemo(
    () => selected ?? { period: "day" as const, anchor: book.today },
    [selected, book.today],
  );
  const viewingCurrent = cashRange(selection, book.today).end === book.today;
  const month = selection.anchor.slice(0, 7);
  const f = useMemo(() => forecast(book, data), [book, data]);
  const colors = palette(data.identity?.theme);
  const immediate = f.bills.filter((b) => b.due <= book.today).reduce((sum, b) => sum + b.remaining, 0);

  const nextDue = f.bills[0]?.due;
  const peak = f.timeline.reduce((max, t) => Math.max(max, t.incoming, t.outgoing), 0);
  const showBills = tab === "bills";
  const names = useMemo(() => new Map(showBills ? data.customers.map(c => [c.id, c.name] as const) : []), [data.customers, showBills]);
  const dueOrders = useMemo(() => showBills ? receivables(f.customers) : [], [showBills, f.customers]);
  const extras = useMemo(() => payableExtras(book, data), [book, data]);
  const reviewBeforeClose = useMemo(() => {
    if (!extras.length || selection.period !== "month") return false;
    const amounts = new Set(extras.map((item) => item.cents));
    return unlinkedExpenses(book).some((e) => e.day.startsWith(month) && amounts.has(e.cents));
  }, [book, extras, month, selection.period]);
  const closed = useMemo(() => selection.period === "month"
    ? book.entries.find(e => e.kind === "close" && e.label === month)?.snapshot
    : undefined, [selection.period, book.entries, month]);
  return (
    <>
      <Segmented
        adaptive
        value={tab}
        onChange={select}
        options={[
          { value: "flow", label: "Flujo" },
          { value: "bills", label: "Cuentas" },
          { value: "plan", label: "Previsión" },
        ]}
      />
      {tab !== "flow" && (
        <Hero dots={false} style={{ backgroundColor: colors.color, gap: space.medium }}>
          <View>
            <Text style={[s.eyebrow, { color: brand.surface }]}>Saldo actual en caja</Text>
            <BigMoney light value={book.balance / 100} size={36} />
          </View>
          {(!!f.owed || !!f.plan.total) && (
            <>
              <View style={{ gap: space.tight }}>
                <Amount light label="Cuentas por pagar" value={f.owed} />
                <Amount light label="Compras previstas · 7 días" value={f.plan.total} />
              </View>
              <View
                style={{
                  backgroundColor: colors.deep,
                  borderRadius: radius.field,
                  padding: space.medium,
                  gap: space.tight,
                }}
              >
                <Amount
                  light
                  label={f.available < 0 ? "Falta por cubrir" : "Quedaría libre"}
                  value={Math.abs(f.available)}
                />
                {book.balance > 0 && f.available >= 0 && (
                  <Bar pct={(100 * f.available) / book.balance} color={brand.gold} height={space.small} />
                )}
                <Text style={[typography.small, { color: brand.surface }]}>
                  {f.available < 0
                    ? "El saldo actual no alcanza para los pagos previstos."
                    : "Tras cubrir ambos importes, sin contar cobros pendientes."}
                </Text>
              </View>
            </>
          )}
        </Hero>
      )}
      {tab !== "bills" && !!nextDue && (tab === "plan" || (viewingCurrent && immediate > 0)) && (
        <Tap
          accessibilityRole="button"
          onPress={() => select("bills")}
          style={[s.row, { minHeight: control.target }]}
        >
          <Ionicons name="time-outline" size={22} color={colors.color} />
          <Text style={[s.label, { flex: 1 }]}>
            {immediate > 0 ? "Por pagar hasta hoy · " + money(immediate) : "Próximo pago · " + date(nextDue)}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.color} />
        </Tap>
      )}
      {tab !== "flow" && !!f.delays.length && (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Entregas por revisar</Text>
          {f.delays.map((delay, i) => (
            <Text key={i} style={s.text}>
              {delay.name} · {delay.expected < book.today
                ? "Sigue pendiente la entrega del " + date(delay.expected)
                : "La entrega del " + date(delay.expected) + " llega tarde"}.
              {delay.cost > 0
                ? " Para el " + date(delay.needed) + " reservamos " + money(delay.cost) + " para cubrir el faltante."
                : " Otra entrega cubre lo necesario para el " + date(delay.needed) + "."}
            </Text>
          ))}
          <Text style={s.small}>
            La proyección incluye la compra original. Revisa la fecha con tu proveedor antes de comprar de nuevo.
          </Text>
        </View>
      )}
      {tab === "flow" && (
        <>
          <CashFlow
            data={data}
            openOrder={openOrder}
            book={book}
            theme={data.identity?.theme}
            selection={selection}
            select={(next) => {
              setSelected(next);
              showSummary();
            }}
          />
          {selection.period === "day" && selection.anchor === book.today && book.balance < 0 && (
            <Text style={s.small}>
              Las salidas superan las entradas. Revisa si falta registrar un cobro o el aporte inicial.
            </Text>
          )}
          {viewingCurrent && (
            <Card style={{ gap: space.tight }}>
              <Text style={s.title}>¿Qué pasó hoy?</Text>
              {f.bills.length > 0 && (
                <PurchaseRow
                  icon="checkmark-circle-outline"
                  title="Pagué una deuda pendiente"
                  hint="Elige la cuenta para anotar el pago completo o una parte."
                  onPress={() => {
                    select("bills");
                    showSummary();
                  }}
                />
              )}
              {everydayKeys.map((key) => (
                <View key={key}>
                  <View style={s.divider} />
                  <PurchaseRow
                    icon={everyday[key].icon}
                    title={everyday[key].title}
                    hint={everyday[key].hint}
                    onPress={() => open({ kind: key })}
                  />
                </View>
              ))}
              <View style={s.divider} />
              <Text style={s.small}>
                Los cobros y las compras de ingredientes ya actualizan Caja. Anótalos una sola vez.
              </Text>
              <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-around" }]}>
                <GhostButton label="Cobrar pedido" onPress={orders} />
                <GhostButton label="Anotar compra" onPress={buy} />
              </View>
            </Card>
          )}
        </>
      )}
      {tab === "bills" && (
        <>
          <Card>
            <Eyebrow>Lo que debo</Eyebrow>
            <Text style={s.title}>{money(f.owed)}</Text>
            {f.bills.slice(0, billLimit).map((b) => (
              <View key={b.sequence} style={{ gap: space.tight }}>
                <View style={s.divider} />
                <Text style={s.label}>
                  {b.supplier ?? b.label} · {money(b.remaining)}
                </Text>
                <Text style={[s.text, b.due < book.today && { color: brand.danger }]}>
                  {b.item ? b.item + " · " : ""}Cuenta #{b.sequence}
                  {"\n"}
                  {b.due < book.today ? "Vencida" : b.due === book.today ? "Vence hoy" : "Vence"} ·{" "}
                  {date(b.due)}
                </Text>
                <GhostButton
                  label="Anotar pago total o parcial"
                  onPress={() => open({ kind: "payment", bill: b })}
                />
              </View>
            ))}
            {f.bills.length > billLimit && (
              <GhostButton label={"Ver más cuentas · " + billLimit + " de " + f.bills.length}
                onPress={() => moreBills(n => n + 12)} />
            )}
            <PrimaryButton label="Anotar otro gasto por pagar" onPress={() => open({ kind: "bill" })} />
          </Card>
          <Card>
            <Eyebrow>Lo que me deben</Eyebrow>
            <Amount label="Ya entregado" value={f.outstanding} strong />
            <Amount label="Pendiente de entrega" value={f.expected} />
            {dueOrders.slice(0, orderLimit).map(({ order: o, balance }) => (
              <View key={o.quote} style={{ gap: 4 }}>
                <View style={s.divider} />
                <Amount label={names.get(o.customer) ?? "Cliente"} value={balance} />
                <Text style={s.small}>
                  {o.cart ? "Venta conjunta" : o.product} ·{" "}
                  {o.status === "delivered"
                    ? "Entregado"
                    : "Entrega prevista el " + date(o.delivery.slice(0, 10))}
                </Text>
                {o.paymentDue && <Text style={s.label}>{paymentLabel(o.paymentDue, book.today)}</Text>}
              </View>
            ))}
            {dueOrders.length > orderLimit && (
              <GhostButton label={"Ver más cobros · " + orderLimit + " de " + dueOrders.length}
                onPress={() => moreOrders(n => n + 12)} />
            )}
            <GhostButton label="Ver pedidos y registrar cobros" onPress={orders} />
          </Card>
        </>
      )}
      {tab === "plan" && (
        <Card>
          <Eyebrow>Saldo previsto al {date(f.plan.end)}</Eyebrow>
          <Text style={s.title}>{money(f.balance)}</Text>
          <Text style={s.small}>
            Los cobros se proyectan para la fecha acordada o, si falta, para la entrega. Lo vencido y las
            entregas realizadas sin fecha de cobro se estiman para hoy.
          </Text>
          {f.timeline.map((t) => (
            <View key={t.day} style={{ gap: 7 }}>
              <View style={s.divider} />
              <Amount label={"Saldo al " + date(t.day)} value={t.balance} />
              {!!t.gap && <Text style={s.text}>Si pagas antes de cobrar, te faltan {money(t.gap)}.</Text>}
              <CashBars incoming={t.incoming} outgoing={t.outgoing} peak={peak} />
            </View>
          ))}
          {!f.timeline.length && <Text style={s.text}>Sin movimientos previstos.</Text>}
        </Card>
      )}
      {tab === "flow" && selection.period === "month" && (
        <Card>
          <Details key={month} label={(closed ? "Cierre guardado" : "Gastos y cierre") + " · " + date(month)}>
            <Amount label="Gastos del mes" value={monthlyExpenses(book, month)} />
            <Text style={s.small}>
              Las cuentas por pagar cuentan como gasto al registrarlas. Las compras de inventario se reflejan
              al usar los insumos.
            </Text>
            {closed ? (
              <>
                <Eyebrow>Cierre guardado</Eyebrow>
                <Amount label="Apertura" value={closed.opening} />
                <CashBars incoming={closed.incoming} outgoing={closed.outgoing} />
                <Amount label="Cierre" value={closed.closing} strong />
                <View style={s.divider} />
                <Amount label="Ventas con costo" value={closed.measured} />
                {!!closed.commercial && <Amount label="Reembolsos definitivos" value={closed.commercial} />}
                <Amount label="Resultado tras gastos" value={closed.profit} />
                {!!closed.missing && (
                  <Text style={s.small}>Entregas sin costo excluidas · {closed.missing}</Text>
                )}
              </>
            ) : month < current ? (
              <>
                {reviewBeforeClose && (
                  <>
                    <Text style={s.label}>Hay gastos del mismo importe que adicionales pendientes. Si corresponden al mismo pago, vincúlalos antes de cerrar.</Text>
                    <GhostButton label="Revisar adicionales" onPress={() => open({ kind: "expense" })} />
                  </>
                )}
                <PrimaryButton label="Cerrar mes" onPress={() => open({ kind: "close", month })} />
              </>
            ) : (
              <Text style={s.small}>El cierre estará disponible al terminar el mes.</Text>
            )}
          </Details>
        </Card>
      )}
      {action && (
        <EntryForm
          action={action}
          extras={action.kind === "expense" ? extras : undefined}
          book={book}
          session={session}
          reload={reload}
          available={f.available}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}
