import { Choice } from "./Browse";
import { Amount, CashBars } from "./MoneyRows";
import { BusinessInput } from "./BusinessInput";
import { CashWeek } from "./CashWeek";
import { palette } from "./panelIdentity";
import { brand, space, radius, typography, control } from "../brand";

import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, useMemo } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { Bar, Card, Eyebrow, s, Hero, BigMoney } from "../member/ui";
import {
  Sheet,
  PrimaryButton,
  GhostButton,
  Chips,
  Field,
  DateField,
  FormError,
  Segmented,
} from "../member/finance/kit";
import { money, numberField, type Workshop } from "./model";
import { paymentLabel } from "./orders";
import { shiftMonth } from "./insights";
import {
  cashSources,
  receivables,
  cashPeriod,
  forecast,
  kinds,
  monthlyExpenses,
  payableExtras,
  type Kind,
  type Book,
  type Bill,
} from "./cash";

type Props = {
  bills?: boolean;
  book: Book;
  data: Workshop;
  session: Session;
  reload: () => Promise<void>;
  orders: () => void;
};
type Action = { kind: Kind; bill?: Bill; month?: string };
const date = (day: string) => day.split("-").reverse().join("/");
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
  const linked = extras.find((item) => item.key === target);
  const choosing = kind === "expense" && extras.length > 0;
  const name = linked?.label ?? label.trim();
  function check() {
    try {
      if (!label.trim()) throw new Error("Escribe el concepto.");
      if (bill && !amount.trim()) throw Error("Escribe el abono o selecciona el saldo completo.");
      const value = month ? 0 : numberField(amount, "Importe", true, 1, 100000000);
      if (bill && value > bill.remaining) throw new Error("El abono supera la deuda.");
      if (kind === "withdrawal" && value > book.balance) throw new Error("El retiro supera el saldo.");
      setError("");
      setConfirm(value);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function save() {
    if (busy || confirm === undefined) return;
    setBusy(true);
    setError("");
    try {
      await api("business/cash", session, {
        sequence,
        kind,
        label: name.slice(0, 100),
        extraQuote: linked?.key,
        cents: confirm,
        bill: bill?.sequence,
        due: kind === "bill" ? deadline : undefined,
      });
      close();
      await reload();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={kinds[kind]} onClose={close} busy={busy}>
      {confirm === undefined && !month ? (
        <>
          <Text style={s.small}>
            {bill
              ? "Registra solo el dinero que ya entregaste. SOMA no realiza transferencias."
              : "Fecha de registro · " +
                date(book.today) +
                ". Las compras de inventario y los cobros de pedidos ya se incluyen automáticamente."}
          </Text>
          {kind === "expense" && !choosing && (
            <Text style={s.small}>
              Este gasto reduce la ganancia. Para pagar un adicional, primero termina la preparación y revisa
              si el pago ya figura en Caja.
            </Text>
          )}
          {choosing && (
            <Field label="¿Qué pagaste?">
              <Choice
                hint="Buscar pedido o cliente"
                items={[
                  { key: "general", label: "Otro gasto del negocio" },
                  ...extras.map((item) => ({ key: item.key, label: item.label + " · " + money(item.cents) })),
                ]}
                selected={target}
                onPick={(key) => {
                  selectTarget(key);
                  setError("");
                }}
              />
              <Text style={s.small}>
                Elige el pedido si el adicional ya forma parte del costo de producción.
              </Text>
            </Field>
          )}
          {linked ? (
            <>
              <Text style={s.title}>{money(linked.cents)}</Text>
              <PrimaryButton label="Revisar pago del adicional" onPress={() => setConfirm(linked.cents)} />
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
                  <Field label="Concepto o proveedor">
                    <BusinessInput
                      accessibilityLabel="Concepto o proveedor"
                      maxLength={100}
                      value={label}
                      onChangeText={setLabel}
                    />
                  </Field>
                )}
                <Field label={bill ? "Importe del abono (USD)" : "Importe (USD)"}>
                  <BusinessInput
                    accessibilityLabel="Importe"
                    selectTextOnFocus
                    currency
                    keyboardType="decimal-pad"
                    maxLength={12}
                    value={amount}
                    onChangeText={setAmount}
                  />
                </Field>
                {bill && (
                  <GhostButton
                    label="Usar saldo completo"
                    onPress={() => setAmount((bill.remaining / 100).toFixed(2))}
                  />
                )}
                {kind === "bill" && (
                  <Field label="Vencimiento">
                    <DateField today={book.today} value={deadline} onChange={setDeadline} />
                  </Field>
                )}
                <PrimaryButton label={bill ? "Revisar abono" : "Revisar movimiento"} onPress={check} />
              </>
            )
          )}
        </>
      ) : (
        <>
          <Text style={s.title}>{bill?.supplier ?? name}</Text>
          {linked && (
            <Text style={s.text}>
              Este pago sale de Caja. El pedido ya incluye el costo y tu ganancia se mantiene.
            </Text>
          )}
          {month ? (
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
              {kind === "withdrawal" && confirm! > available && (
                <FormError text="El retiro compromete dinero previsto para compras o cuentas pendientes." />
              )}
              <Text style={s.small}>Registro permanente. SOMA no transfiere dinero.</Text>
            </>
          )}
          <PrimaryButton
            label={month ? "Confirmar cierre" : bill ? "Confirmar abono" : "Confirmar movimiento"}
            busy={busy}
            onPress={save}
          />
          <GhostButton
            label={choosing ? "Volver" : bill ? "Ajustar abono" : "Cancelar"}
            onPress={bill || choosing ? () => setConfirm(undefined) : close}
            disabled={busy}
          />
        </>
      )}
      {!!error && <FormError text={error} />}
    </Sheet>
  );
}

function MovementSummary({ book, period }: { book: Book; period: string }) {
  const { opening, incoming, outgoing, movements, closing } = cashPeriod(book, period);
  return (
    <>
      <Amount label="Saldo inicial" value={opening} />
      <CashBars incoming={incoming} outgoing={outgoing} />
      <Amount label="Saldo final" value={closing} strong />
      {Object.keys(movements).length > 0 && (
        <>
          <View style={s.divider} />
          <Eyebrow>Detalle de movimientos</Eyebrow>
          {(Object.keys(movements) as (keyof typeof cashSources)[])
            .sort((a, b) => movements[b]! - movements[a]!)
            .map((key) => (
              <Amount key={key} label={cashSources[key]} value={movements[key]!} />
            ))}
        </>
      )}
    </>
  );
}

export function CashPanel({ bills, book, data, session, reload, orders }: Props) {
  const [tab, select] = useState<"day" | "bills" | "plan" | "month">(bills ? "bills" : "day");
  const [action, open] = useState<Action>();
  const current = book.today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const f = useMemo(() => forecast(book, data), [book, data]);
  const colors = palette(data.identity?.theme);
  const immediate = f.bills.filter((b) => b.due <= book.today).reduce((sum, b) => sum + b.remaining, 0);

  const nextDue = f.bills[0]?.due;
  const peak = f.timeline.reduce((max, t) => Math.max(max, t.incoming, t.outgoing), 0);
  const names = new Map(data.customers.map((c) => [c.id, c.name]));
  const days = book.days.filter((d) => d.day.startsWith(month));
  const entries = book.entries.filter((e) => e.day.startsWith(month) && e.kind !== "close").reverse();
  const closed = book.entries.find((e) => e.kind === "close" && e.label === month)?.snapshot;
  const actions: Kind[] = ["expense", "bill", "deposit", "withdrawal"];
  return (
    <>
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
      {tab !== "bills" && !!nextDue && (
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
      {!!f.delays.length && (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Hay insumos que podrían llegar tarde</Text>
          {f.delays.map((delay, i) => (
            <Text key={i} style={s.text}>
              {delay.name} se necesita el {date(delay.needed)}. La entrega del proveedor está prevista para el{" "}
              {date(delay.expected)}. Reservamos {money(delay.cost)} para cubrir el faltante.
            </Text>
          ))}
          <Text style={s.small}>
            Un retraso podría afectar la entrega y el cobro. La proyección mantiene también la compra
            original. Revisa la fecha con tu proveedor antes de comprar de nuevo.
          </Text>
        </View>
      )}
      <Segmented
        adaptive
        value={tab}
        onChange={select}
        options={[
          { value: "day", label: "Hoy" },
          { value: "bills", label: "Cuentas" },
          { value: "plan", label: "Flujo" },
          { value: "month", label: "Mes" },
        ]}
      />
      {tab === "day" && (
        <>
          <CashWeek key={book.today} book={book} theme={data.identity?.theme} />
          {book.balance < 0 && (
            <Text style={s.small}>
              Las salidas superan las entradas. Revisa si falta registrar un cobro o el aporte inicial.
            </Text>
          )}
          <Card>
            <Eyebrow>Registrar movimiento</Eyebrow>
            <Chips
              items={actions.map((key) => ({ key, label: kinds[key] }))}
              onPick={(key) => open({ kind: key as Kind })}
            />
            <Text style={s.small}>
              Los aportes y retiros modifican el saldo sin cambiar el resultado de las ventas.
            </Text>
          </Card>
        </>
      )}
      {tab === "bills" && (
        <>
          <Card>
            <Eyebrow>Por pagar</Eyebrow>
            <Text style={s.title}>{money(f.owed)}</Text>
            {f.bills.map((b) => (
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
                <GhostButton label="Registrar abono" onPress={() => open({ kind: "payment", bill: b })} />
              </View>
            ))}
            <PrimaryButton label="Nueva cuenta por pagar" onPress={() => open({ kind: "bill" })} />
          </Card>
          <Card>
            <Eyebrow>Saldos de clientes</Eyebrow>
            <Amount label="Ya entregado" value={f.outstanding} strong />
            <Amount label="Pendiente de entrega" value={f.expected} />
            {receivables(f.customers).map(({ order: o, balance }) => (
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
      {tab === "month" && (
        <>
          <Card>
            <Text style={s.title}>{date(month)}</Text>
            <GhostButton
              label="Mes anterior"
              disabled={month === "2000-01"}
              onPress={() => setMonth(shiftMonth(month, -1))}
            />
            {month < current && (
              <GhostButton label="Mes siguiente" onPress={() => setMonth(shiftMonth(month, 1))} />
            )}
            {!closed && <MovementSummary book={book} period={month} />}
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
              <PrimaryButton label="Cerrar mes" onPress={() => open({ kind: "close", month })} />
            ) : (
              <Text style={s.small}>El cierre estará disponible al terminar el mes.</Text>
            )}
          </Card>
          <Card>
            <Eyebrow>Caja por día</Eyebrow>
            {days.map((d) => (
              <Text style={s.text} key={d.day}>
                {date(d.day)} · +{money(d.incoming)} · −{money(d.outgoing)}
              </Text>
            ))}
            {!days.length && <Text style={s.small}>Sin movimientos de dinero.</Text>}
          </Card>
          <Card>
            <Eyebrow>Cuentas y movimientos de caja</Eyebrow>
            {entries.map((e) => (
              <Text key={e.sequence} style={s.text}>
                #{e.sequence} · {date(e.day)} · {e.extraQuote ? "Adicional del pedido" : kinds[e.kind]}{" "}
                {e.bill ? "#" + e.bill : ""} · {e.label} · {money(e.cents)}
              </Text>
            ))}
            {!entries.length && <Text style={s.small}>Sin registros.</Text>}
          </Card>
        </>
      )}
      {action && (
        <EntryForm
          action={action}
          extras={action.kind === "expense" ? payableExtras(book, data) : undefined}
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
