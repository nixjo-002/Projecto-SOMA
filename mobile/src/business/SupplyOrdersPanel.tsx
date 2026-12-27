import { stockId, purchaseBalance } from "./inventory";
import { initialPayment, PurchasePaymentFields } from "./PurchasePaymentFields";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { Bar, Card, Eyebrow, s } from "../member/ui";
import { DateField, Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import { Browse, Choice } from "./Browse";
import { BusinessInput } from "./BusinessInput";
import { money, numberField, type Workshop } from "./model";
import { currentIds } from "./offerHistory";
import { splitPurchase, pending, supplyOrders, type SupplyOrder } from "./supplyOrders";
import { brand } from "../brand";
type Props = { data: Workshop; session: Session; refresh: () => void };
type Initial = { offer: string; packs: number; expected: string };
const date = (v: string) => v.split("-").reverse().join("/");
export function SupplyForm({
  data,
  session,
  refresh,
  close,
  initial,
  order,
}: { close: () => void; initial?: Initial; order?: SupplyOrder } & Props) {
  useMovementDraft(true);
  const today = data.cash?.today ?? todayEcuador();
  const [id, pick] = useState(order?.offer ?? initial?.offer ?? "");
  const [expected, change] = useState(initial?.expected ?? today);
  const [expiry, setExpiry] = useState("");
  const [payment, setPayment] = useState(initialPayment);
  const [qty, quantity] = useState(String(order ? pending(order) : (initial?.packs ?? 1)));
  const [cost, price] = useState("");

  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [review, confirm] = useState<{ body: object; summary: string; cancel: boolean }>();
  const [version] = useState(data.stock.version);
  const [number] = useState(order?.number ?? (data.stock.supplies?.[0]?.number ?? 0) + 1);
  const item = data.offers.find((o) => o.id === id);
  const options = useMemo(() => {
    const current = currentIds(data.offers);
    const active = new Set(data.stock.supplies?.filter(pending).map((o) => stockId(data.stock, o.offer)));
    return data.offers
      .filter((o) => current.has(o.id) && !active.has(stockId(data.stock, o.id)))
      .map((o) => ({ key: o.id, label: o.name + " · " + o.supplier + " · " + o.size + " " + o.unit }));
  }, [data]);
  function check(cancel = false) {
    try {
      fail("");
      if (!item) throw Error("Elige un insumo.");
      const base = { version, number };
      if (cancel) {
        confirm({
          body: { ...base, cancel: true },
          summary:
            "Cancelar los " +
            (order ? pending(order) : 0) +
            " paquetes pendientes. Se mantendrán los lotes recibidos y las cuentas por pagar.",
          cancel: true,
        });
        return;
      }
      const packs = numberField(qty, "Paquetes", false, 1, order ? pending(order) : 100000);
      const summary = packs + " × " + item.size + " " + item.unit;
      if (!order) {
        confirm({
          body: { ...base, offer: id, packs, expected },
          summary:
            summary +
            " · Entrega prevista el " +
            date(expected) +
            ". La orden se guarda sin enviar mensajes ni modificar caja o inventario.",
          cancel: false,
        });
        return;
      }
      const cents = numberField(cost, "Costo recibido", true, 1, 100000000);
      const { paid, due } = splitPurchase(cents, payment);
      const balance = purchaseBalance(data.stock.lots, data.stock.today ?? today, id, item.size * packs, data.stock.versions);
      confirm({
        body: {
          ...base,
          packs,
          cents,
          expiry: expiry || undefined,
          paid,
          due,
          cancel: false,
        },
        summary:
          summary +
          "\nInventario · " +
          balance.before +
          " " +
          item.unit +
          " + " +
          packs * item.size +
          " " +
          item.unit +
          " = " +
          balance.after +
          " " +
          item.unit +
          "\nCosto " +
          money(cents) +
          (expiry ? "\nCaducidad · " + date(expiry) : "") +
          "\nSalida de caja · " +
          money(paid) +
          (due ? "\nDeuda · " + money(cents - paid) + " hasta el " + date(due) : "\nPago completo"),
        cancel: false,
      });
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function send() {
    if (!review || busy) return;
    wait(true);
    try {
      await api(order ? "business/receive" : "business/supply", session, review.body);
      close();
      refresh();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Sheet
      visible
      pageKey={review ? "confirm" : "edit"}
      title={order ? "Recibir orden #" + number : "Nueva orden de compra"}
      busy={busy}
      onClose={close}
    >
      {item && (
        <>
          <Text style={s.title}>{item.name}</Text>
          <Text style={s.text}>
            {item.supplier} · {item.size} {item.unit} por paquete
          </Text>
        </>
      )}
      {review ? (
        <>
          <Text style={s.text}>{review.summary}</Text>
          <PrimaryButton
            tone={review.cancel ? "danger" : "forest"}
            label={review.cancel ? "Confirmar cancelación" : order ? "Confirmar recepción" : "Guardar orden"}
            onPress={send}
            busy={busy}
          />
          <GhostButton
            label="Volver"
            disabled={busy}
            onPress={() => {
              confirm(undefined);
              fail("");
            }}
          />
        </>
      ) : (
        <>
          {!order && (
            <Text style={s.small}>
              Usa una orden si todavía esperas la entrega. Cuando recibas los paquetes, registra aquí la
              cantidad y el pago. SOMA no envía la orden al proveedor.
            </Text>
          )}
          {!order &&
            !initial &&
            (options.length ? (
              <Choice items={options} hint="Buscar insumo o proveedor" selected={id} onPick={pick} />
            ) : (
              <Text style={s.text}>
                {data.offers.length
                  ? "Ya hay órdenes abiertas para estos insumos. Registra la entrega en la orden correspondiente."
                  : "Registra primero un insumo y su proveedor en Insumos."}
              </Text>
            ))}
          {order && (
            <Text style={s.small}>
              Por recibir · {pending(order)} de {order.packs}. Registra solo lo que recibiste hoy.
            </Text>
          )}
          <Field label={order ? "Paquetes recibidos" : "Paquetes"}>
            <BusinessInput
              accessibilityLabel="Paquetes"
              keyboardType="number-pad"
              value={qty}
              selectTextOnFocus
              onChangeText={quantity}
            />
          </Field>
          {order ? (
            <>
              <Field label="Total de esta entrega (USD)">
                <BusinessInput
                  currency
                  selectTextOnFocus
                  accessibilityLabel="Costo de esta entrega"
                  keyboardType="decimal-pad"
                  value={cost}
                  onChangeText={price}
                />
              </Field>
              <Field label="Caducidad del lote · opcional">
                <DateField today={today} optional min={today} value={expiry} onChange={setExpiry} />
              </Field>
              <PurchasePaymentFields
                payment={payment}
                change={setPayment}
                today={today}
                total={
                  /^\d+([.,]\d{1,2})?$/.test(cost.trim())
                    ? Math.round(Number(cost.replace(",", ".")) * 100)
                    : undefined
                }
              />
            </>
          ) : (
            <Field label="Entrega prevista">
              <DateField value={expected} today={today} onChange={change} />
            </Field>
          )}
          <PrimaryButton
            disabled={!item}
            label={order ? "Revisar recepción" : "Revisar orden"}
            onPress={() => check()}
          />
          {order && <GhostButton label="Cancelar lo pendiente" onPress={() => check(true)} />}
        </>
      )}
      <FormError text={error} />
    </Sheet>
  );
}
export function SupplyOrdersPanel(props: Props & { bills: () => void }) {
  const { data } = props;
  const rows = useMemo(() => supplyOrders(data), [data]);
  const [form, open] = useState<SupplyOrder | "new">();
  const today = data.cash?.today ?? todayEcuador();
  const count = rows.filter((o) => o.left).length;
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text style={s.title}>{count === 1 ? "1 orden pendiente" : count + " órdenes pendientes"}</Text>
        <Text style={s.small}>
          Órdenes abiertas y las últimas 50 registradas. Cada orden corresponde a una presentación.
        </Text>
        <PrimaryButton label="Nueva orden" onPress={() => open("new")} />
      </View>
      <Browse
        items={rows}
        hint="Buscar proveedor o insumo"
        label={(o) => o.item.supplier + " " + o.item.name + " #" + o.number}
      >
        {(o) => (
          <Card key={o.number}>
            <Eyebrow>
              #{o.number} · {o.item.supplier}
            </Eyebrow>
            <Text style={s.title}>
              {o.item.name} · {o.item.size} {o.item.unit}
            </Text>
            <Text style={s.text}>
              Paquetes recibidos · {o.received} de {o.packs}
            </Text>
            <Bar pct={(100 * o.received) / o.packs} track={brand.line} color={brand.forest} />
            {o.left ? (
              <>
                <Text style={[s.label, o.expected < today && { color: brand.danger }]}>
                  {o.expected < today ? "Atrasada" : "Entrega prevista"} · {date(o.expected)}
                </Text>
                <PrimaryButton label="Registrar entrega" onPress={() => open(o)} />
              </>
            ) : (
              <Text style={s.label}>{o.cancelled ? "Resto cancelado" : "Entrega completa"}</Text>
            )}
            {!!o.debt && <GhostButton label={"Ver deuda · " + money(o.debt)} onPress={props.bills} />}
          </Card>
        )}
      </Browse>
      {!!form && (
        <SupplyForm {...props} order={form === "new" ? undefined : form} close={() => open(undefined)} />
      )}
    </>
  );
}
