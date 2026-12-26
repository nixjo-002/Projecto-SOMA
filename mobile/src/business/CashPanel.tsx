import { Amount, CashBars } from "./MoneyRows";
import { BusinessInput } from "./BusinessInput";
import { useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { Card, Eyebrow, s, Hero, BigMoney } from "../member/ui";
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
import { due } from "./orders";
import { shiftMonth } from "./insights";
import { forecast, kinds, monthlyExpenses, type Kind, type Book, type Bill } from "./cash";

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
}: { action: Action; close: () => void; available: number } & Pick<Props, "book" | "session" | "reload">) {
  const { kind, bill, month } = action;
  const [label, setLabel] = useState(bill?.label ?? month ?? "");
  const [amount, setAmount] = useState("");
  const [deadline, setDeadline] = useState(book.today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<number | undefined>(month ? 0 : undefined);
  const [sequence] = useState(book.entries.length + 1);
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
        label: label.trim(),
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
      ) : (
        <>
          <Text style={s.title}>{bill?.supplier ?? label.trim()}</Text>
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
                    ". Cuenta como gasto ahora y se descontará de caja al pagar."
                  : "Saldo de caja después del movimiento · " +
                    money(book.balance + (kind === "deposit" ? confirm! : -confirm!))}
              </Text>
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
            label={bill ? "Ajustar abono" : "Cancelar"}
            onPress={bill ? () => setConfirm(undefined) : close}
            disabled={busy}
          />
        </>
      )}
      {!!error && <FormError text={error} />}
    </Sheet>
  );
}

export function CashPanel({ bills, book, data, session, reload, orders }: Props) {
  const [tab, select] = useState<"day" | "bills" | "plan" | "month">(bills ? "bills" : "day");
  const [action, open] = useState<Action>();
  const current = book.today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const f = forecast(book, data);
  const peak = f.timeline.reduce((max, t) => Math.max(max, t.incoming, t.outgoing), 0);
  const day = book.days.find((d) => d.day === book.today);
  const days = book.days.filter((d) => d.day.startsWith(month));
  const entries = book.entries.filter((e) => e.day.startsWith(month) && e.kind !== "close").reverse();
  const closed = book.entries.find((e) => e.kind === "close" && e.label === month)?.snapshot;
  const actions: Kind[] = ["expense", "bill", "deposit", "withdrawal"];
  return (
    <>
      <Hero>
        <Eyebrow light>Saldo de caja y transferencias</Eyebrow>
        <BigMoney light value={book.balance / 100} />
        <View style={{ height: 1, backgroundColor: "rgba(255,255,255,0.22)", marginVertical: 5 }} />
        <Amount light label="Deudas pendientes" value={f.owed} />
        <Amount light label="Compras de 7 días" value={f.plan.total} />
        <Amount
          light
          strong
          label={f.available < 0 ? "Falta para reservar" : "Disponible tras reservas"}
          value={Math.abs(f.available)}
        />
      </Hero>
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
            Solo podrás cobrar al entregar si consigues los insumos a tiempo. La proyección mantiene también
            la compra original. Revisa la fecha con tu proveedor antes de comprar de nuevo.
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
          <Card>
            <Eyebrow>{date(book.today)}</Eyebrow>
            <Amount
              label="Saldo inicial"
              value={book.balance - (day?.incoming ?? 0) + (day?.outgoing ?? 0)}
            />
            <CashBars incoming={day?.incoming ?? 0} outgoing={day?.outgoing ?? 0} />
            <Text style={s.small}>
              Incluye cobros, devoluciones y compras de inventario. Registra el saldo inicial como aporte solo
              si aún no figura en caja.
            </Text>
          </Card>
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
              <View key={b.sequence}>
                <Text style={s.label}>
                  {b.label} · {money(b.remaining)}
                </Text>
                <Text style={s.text}>
                  {b.due < book.today ? "Vencida" : "Vence"} · {date(b.due)} · #{b.sequence}
                </Text>
                <GhostButton label="Registrar abono" onPress={() => open({ kind: "payment", bill: b })} />
              </View>
            ))}
            <PrimaryButton label="Nueva cuenta por pagar" onPress={() => open({ kind: "bill" })} />
          </Card>
          <Card>
            <Eyebrow>Por cobrar</Eyebrow>
            <Text style={s.title}>{money(f.customers.reduce((n, o) => n + due(o), 0))}</Text>
            {f.customers.map((o) => (
              <Text key={o.quote} style={s.text}>
                {data.customers.find((c) => c.id === o.customer)?.name} · {o.product} ·{" "}
                {date(o.delivery.slice(0, 10))} · {money(due(o))}
              </Text>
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
            Proyección con cobros al entregar, pagos al vencer y compras al recibir o al iniciar. Los atrasos
            cuentan hoy. El saldo real solo cambia al registrar movimientos.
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
            <Text style={s.label}>Gastos del mes · {money(monthlyExpenses(book, month))}</Text>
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
            <Eyebrow>Registros manuales</Eyebrow>
            {entries.map((e) => (
              <Text key={e.sequence} style={s.text}>
                #{e.sequence} · {date(e.day)} · {kinds[e.kind]} {e.bill ? "#" + e.bill : ""} · {e.label} ·{" "}
                {money(e.cents)}
              </Text>
            ))}
            {!entries.length && <Text style={s.small}>Sin registros.</Text>}
          </Card>
        </>
      )}
      {action && (
        <EntryForm
          action={action}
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
