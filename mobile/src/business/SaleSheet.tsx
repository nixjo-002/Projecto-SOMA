import { CancelPreparation, CancellationDetail } from "./CancelPreparation";
import { CollectionButton } from "./CollectionButton";
import type { CollectionNotice } from "./collection";
import { PurchaseRow } from "./PurchaseRow";
import { deliveryAction, deliveryBalance } from "./handoff";
import { RequestSupplies, useRequestSupplies } from "./RequestSupplies";
import { availableDelivery, supplyWarning } from "./requestPlan";
import { Details } from "./Details";
import { PaymentAgreement } from "./PaymentAgreement";
import { correctionBalance } from "./paymentHistory";
import { RefundChoice, type RefundKind } from "./RefundChoice";
import { BusinessInput } from "./BusinessInput";
import { Choice } from "./Browse";
import { DeliveryTimes } from "./DeliveryTimes";
import { useRef, useState } from "react";
import { Keyboard, Text, Image } from "react-native";
import { pickImage } from "./pickImage";
import { api, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, s } from "../member/ui";
import {
  Field,
  FormError,
  GhostButton,
  PrimaryButton,
  Sheet,
  DateField,
  Segmented,
} from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import { money, numberField, type Workshop } from "./model";
import { when, labels, overlaps, previewSlot, startsInPast, earlierSlot } from "./orders";
import { paymentReceipt, saleTotals, type SaleTask } from "./sales";
import type { Task } from "./OrderSheet";

type Props = {
  task: SaleTask;
  data: Workshop;
  session: Session;
  open: (task: Task) => void;
  close: () => void;
  saved: (tab: string, notice?: CollectionNotice) => void;
};
function dollars(value: string, max: number, label: string) {
  return numberField(value || "0", label, true, 0, max);
}
export function SaleSheet({ task, data, session, open, close, saved }: Props) {
  const { cart, draft } = task;
  const [mode, setMode] = useState<"detail" | "pay" | "refund">("detail");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const customers = data.customers.filter((c) => c.id !== data.shop.id);
  const [customer, pick] = useState(draft && !customers.length ? "new" : "");
  const today = todayEcuador();
  const [day, pickDay] = useState(draft?.request.delivery.slice(0, 10) ?? today);
  const [hour, setHour] = useState(draft?.request.delivery.slice(11) ?? "");
  const [buffer, setBuffer] = useState("0");
  const [discount, setDiscount] = useState("");
  const [amount, setAmount] = useState("");
  const [chosenMethod, setMethod] = useState<"cash" | "transfer">("cash");
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<string>();
  const [receipt, setReceipt] = useState<string>();
  const [image, view] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  useMovementDraft(!!draft || mode !== "detail" || busy);
  const lines = data.orders.filter((l) => l.cart === cart).sort((a, b) => a.starts.localeCompare(b.starts));
  const total = saleTotals(lines);
  const unfinished = lines.filter((line) => line.status === "confirmed" || line.status === "preparing");
  const pending = unfinished.find((line) => line.status === "preparing") ?? unfinished[0];
  const DeliveryButton = total.due > 0 ? GhostButton : PrimaryButton;
  const entries = (data.salePayments ?? []).filter((e) => e.cart === cart);
  const original = draft?.lines.reduce((s, q) => s + q.snapshot.sale, 0) ?? 0;
  const predicted = draft?.lines.reduce((s, q) => s + q.snapshot.cost, 0) ?? 0;
  const minutes = draft?.lines.reduce((s, q) => s + q.snapshot.minutes, 0) ?? 0;
  const blocked = !!data.closedDays?.includes(day);
  const slot = previewSlot(day, hour, minutes, buffer);
  const conflict = slot && data.orders.some((o) => overlaps(slot, o));
  const past = !!slot && startsInPast(slot);
  const suggested = slot && conflict && !past && !blocked ? earlierSlot(slot, data.orders) : null;
  const alternative =
    slot && (blocked || past || conflict) && !suggested
      ? availableDelivery(slot, data.orders, data.closedDays ?? [])
      : null;
  const start = draft && slot && !past && !blocked && !conflict ? slot.starts : undefined;
  const supplies = useRequestSupplies(data, start, draft?.lines);
  const customerName = data.customers.find((c) => c.id === (draft ? customer : lines[0]?.customer))?.name;
  const refund = mode === "refund";
  const [reason, setReason] = useState<RefundKind>("correction");
  const deliveredRefund = refund && lines.every((l) => l.status === "delivered");
  const commercial = deliveredRefund && reason === "commercial";
  let net: number | undefined;
  try {
    net = draft ? original - dollars(discount, original, "Descuento") : total.net;
  } catch {
    net = undefined;
  }
  const adjustment = refund && reason === "correction" ? correctionBalance(entries, chosenMethod) : undefined;
  const method = adjustment?.method ?? chosenMethod;
  const limit = adjustment?.limit ?? (draft ? (net ?? 0) : refund ? total.received : total.due);
  const paymentLabel = draft ? "Anticipo recibido" : refund ? "Corregir o devolver" : "Cobro";
  const consistent = entries.reduce((n, e) => n + e.cents, 0) === total.received;
  async function run(fn: () => Promise<void>) {
    if (sending.current) return;
    setBusy(true);
    sending.current = true;
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la operación.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function confirm(
    title: string,
    message: string,
    path: string,
    body: object,
    details?: SomaDialogSpec["details"],
    note?: string,
  ) {
    Keyboard.dismiss();
    show({
      details,
      note,
      title,
      message,
      actions: [
        { label: "Volver", tone: "cancel" },
        {
          label: title,
          tone: title.includes("Cancelar") || title.includes("pérdida") ? "danger" : "primary",
          onPress: () =>
            void run(async () => {
              await api("business/" + path, session, { cart, ...body });
              saved("order");
            }),
        },
      ],
    });
  }
  function register(cents: number) {
    if (draft || mode !== "pay" || !consistent || total.cancelled) return;
    const sequence = entries.length + 1;
    void run(async () => {
      const result = await api<{ repeated?: boolean }>("business/sale-payment", session, {
        cart, sequence, payment: { commercial: false, cents, method, reference: reference.trim(), proof },
      });
      saved("order", { target: { cart }, sequence, cents, method, repeated: result.repeated });
    });
  }
  function review() {
    if (!draft && !refund) return;
    try {
      const cents = dollars(amount, limit, paymentLabel);
      if (!cents && (!draft || proof || reference.trim())) throw Error("Indica el importe del movimiento.");
      const payment = {
        commercial,
        correction: refund && !commercial ? reason === "correction" : undefined,
        cents: refund ? -cents : cents,
        method,
        reference: reference.trim(),
        proof,
      };
      const paymentRows = cents
        ? [
            { label: paymentLabel, value: money(cents), highlight: !draft },
            { label: "Medio de pago", value: method === "cash" ? "Efectivo" : "Transferencia" },
            ...(proof ? [{ label: "Comprobante", value: "Adjunto" }] : []),
          ]
        : [];
      if (draft) {
        const reduction = dollars(discount, original, "Descuento");
        if (!customer) throw Error("Selecciona un cliente o crea el contacto de la solicitud.");
        if (!slot || startsInPast(slot) || blocked || conflict || net === undefined)
          throw Error("Revisa la entrega y el tiempo de producción.");
        const name = customer === "new" ? draft.request.name + " (nuevo)" : customerName;
        confirm(
          net < predicted ? "Confirmar con pérdida" : "Confirmar venta",
          [name, draft.lines.length + (draft.lines.length === 1 ? " producto" : " productos")]
            .filter(Boolean)
            .join(" · "),
          "sale-book",
          {
            customer,
            delivery: slot.delivery,
            buffer: Number(buffer),
            discount: reduction,
            quotes: draft.lines.map((q) => q.id),
            advance: cents ? payment : undefined,
          },
          [
            { label: "Inicio de preparación", value: when(slot.starts) },
            { label: "Entrega", value: when(slot.delivery) },
            { label: "Descuento", value: money(reduction) },
            { label: "Total", value: money(net), highlight: true },
            ...paymentRows,
            { label: "Por cobrar", value: money(net - cents) },
            net < predicted
              ? { label: "Pérdida prevista", value: money(predicted - net) }
              : { label: "Resultado previsto", value: money(net - predicted) },
          ],
          (data.stock.inventoryMode === "off" ? "" : supplyWarning(supplies)) + "Se reservará el tiempo de preparación.",
        );
      } else {
        confirm(
          commercial ? "Reembolso definitivo" : reason === "return" ? "Confirmar devolución" : "Confirmar ajuste",
          customerName ?? "Venta",
          "sale-payment",
          { sequence: entries.length + 1, payment },
          [
            ...paymentRows,
            { label: "Saldo posterior", value: money(commercial ? total.due : total.due - payment.cents) },
          ],
        );
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function back() {
    if (receipt) {
      setReceipt(undefined);
      return;
    }
    if (image) {
      view(undefined);
      return;
    }
    if (mode === "detail") {
      close();
      return;
    }
    setAmount("");
    setReference("");
    setProof(undefined);
    setError("");
    setMode("detail");
  }
  async function attach() {
    const image = await pickImage("proof");
    if (image) setProof(image);
  }
  const paymentFields = (
    <Card>
      <Eyebrow>
        {paymentLabel}
        {draft ? " · Opcional" : ""}
      </Eyebrow>

      {refund && <RefundChoice delivered={deliveredRefund} value={reason} select={setReason} />}
      <Field label={"Importe en USD · Máximo " + money(limit)}>
        <BusinessInput
          currency
          selectTextOnFocus
          accessibilityLabel={paymentLabel}
          value={amount}
          keyboardType="decimal-pad"
          editable={!busy}
          onChangeText={(text) => { setAmount(text); setError(""); }}
          placeholder="0.00"
        />
      </Field>
      {!draft && !refund && limit > 0 && amount !== (limit / 100).toFixed(2) && (
        <GhostButton disabled={busy} label={"Usar saldo completo · " + money(limit)} onPress={() => {
          setAmount((limit / 100).toFixed(2));
          setError("");
        }} />
      )}
      {adjustment && !adjustment.mixed ? (
        <Text style={s.text}>Cobro original · {method === "cash" ? "Efectivo" : "Transferencia"}</Text>
      ) : (<Segmented
        adaptive
        options={[
          { label: "Efectivo", value: "cash" },
          { label: "Transferencia", value: "transfer" },
        ]}
        value={method}
        onChange={(next) => { if (!busy) setMethod(next); }}
      />)}
      <Field label="Referencia opcional">
        <BusinessInput
          value={reference}
          editable={!busy}
          onChangeText={setReference}
          maxLength={100}
          accessibilityLabel="Referencia"
        />
      </Field>
      {proof && (
        <Image
          source={{ uri: "data:image/jpeg;base64," + proof }}
          style={{ height: 160 }}
          resizeMode="contain"
        />
      )}
      <GhostButton
        label={proof ? "Quitar comprobante" : "Adjuntar comprobante"}
        onPress={() => (proof ? setProof(undefined) : void run(attach))}
        disabled={busy}
      />
      <Text style={s.small}>Registra solo dinero ya recibido o devuelto. La foto queda en el negocio.</Text>
    </Card>
  );
  return (
    <>
      <Sheet
        pageKey={mode}
        visible
        fullHeight
        busy={busy}
        title={
          receipt
            ? "Recibo"
            : image
              ? "Comprobante"
              : draft
                ? "Revisar pedido"
                : mode === "detail"
                  ? "Venta completa"
                  : paymentLabel
        }
        subtitle={draft?.request.name ?? customerName ?? data.shop.name}
        onClose={close}
        onBack={receipt || image || mode !== "detail" ? back : undefined}
      >
        {receipt ? (
          <Card>
            <Text selectable style={[s.text, { lineHeight: 24 }]}>
              {receipt}
            </Text>
            <Text style={s.small}>Mantén pulsado para copiar el recibo.</Text>
            <GhostButton label="Volver a la venta" onPress={back} />
          </Card>
        ) : image ? (
          <Image
            source={{ uri: "data:image/jpeg;base64," + image }}
            style={{ height: 490 }}
            resizeMode="contain"
          />
        ) : draft ? (
          <>
            <Card>
              <Eyebrow>Pedido web · {draft.request.phone}</Eyebrow>
              {draft.lines.map((q) => (
                <Text style={s.label} key={q.id}>
                  {q.snapshot.quantity} × {q.snapshot.product.name} · {money(q.snapshot.sale)}
                </Text>
              ))}
              {!!draft.request.notes && <Text style={s.small}>{draft.request.notes}</Text>}
              <Text style={s.text}>
                Subtotal {money(original)} · Costo previsto {money(predicted)}
              </Text>
              <Details label={discount ? "Descuento · $" + discount : "Añadir descuento"}>
                <Field label="Descuento total en USD">
                  <BusinessInput
                    accessibilityLabel="Descuento"
                    keyboardType="decimal-pad"
                    value={discount}
                    onChangeText={setDiscount}
                    placeholder="0.00"
                  />
                </Field>
              </Details>
              {net === undefined ? (
                <FormError text="El descuento debe estar entre cero y el subtotal." />
              ) : (
                <>
                  <Text style={s.title}>Total {money(net)}</Text>
                  {net < predicted ? (
                    <FormError
                      text={
                        "Pérdida prevista de " +
                        money(predicted - net) +
                        ". Revisa el precio y el rendimiento de las tandas."
                      }
                    />
                  ) : (
                    <Text style={s.label}>Resultado previsto · {money(net - predicted)}</Text>
                  )}
                </>
              )}
            </Card>
            {!customers.length ? (
              <Text style={s.small}>Al confirmar se creará el contacto de {draft.request.name}.</Text>
            ) : (
              <Field label="Cliente">
                <Choice
                  hint="Buscar cliente o teléfono"
                  items={[
                    { key: "new", label: "Crear · " + draft.request.name },
                    ...customers.map((c) => ({
                      key: c.id,
                      label: c.name + (c.phone ? " · " + c.phone : ""),
                    })),
                  ]}
                  selected={customer}
                  onPick={pick}
                />
              </Field>
            )}
            <Card>
              <Eyebrow>Entrega · Ecuador continental</Eyebrow>
              {slot && (
                <>
                  <Text style={s.title}>{when(slot.delivery)}</Text>
                  <Text style={s.text}>
                    Empieza el {when(slot.starts)} · {minutes} min de preparación
                  </Text>
                </>
              )}
              {blocked && <FormError text="Este día está bloqueado para entregas web. Elige otra fecha." />}
              <Details label="Ajustar fecha y horario" initiallyOpen={!slot}>
                <DateField key={day} value={day} onChange={pickDay} today={today} min={today} />
                <Field label="Hora de entrega">
                  <BusinessInput
                    accessibilityLabel="Hora de entrega"
                    placeholder="Ej. 14:30"
                    selectTextOnFocus
                    value={hour}
                    onChangeText={(v) => setHour(v.replace(/^(\d{2})(\d{2})$/, "$1:$2"))}
                    maxLength={5}
                    keyboardType="number-pad"
                  />
                </Field>
                <DeliveryTimes
                  day={day}
                  hour={hour}
                  minutes={minutes}
                  buffer={buffer}
                  orders={data.orders}
                  closedDays={data.closedDays}
                  select={(date, time) => {
                    pickDay(date);
                    setHour(time);
                    setError("");
                  }}
                />
                <Field label="Tiempo para entregar (minutos)">
                  <BusinessInput
                    accessibilityLabel="Anticipación"
                    value={buffer}
                    onChangeText={setBuffer}
                    keyboardType="number-pad"
                  />
                </Field>
              </Details>
              {!slot && <FormError text="Revisa la hora y los minutos para entregar." />}
              {past ? (
                <FormError text="Ya no alcanza el tiempo para preparar este pedido." />
              ) : (
                !!conflict && <FormError text="Se cruza con otro pedido." />
              )}
              {alternative && (
                <GhostButton
                  label={"Probar entrega · " + when(alternative)}
                  onPress={() => {
                    pickDay(alternative.slice(0, 10));
                    setHour(alternative.slice(11));
                    setError("");
                  }}
                />
              )}
              {slot && slot.delivery !== draft.request.delivery && (
                <Text style={s.small}>
                  El cliente pidió {when(draft.request.delivery)}. Acuerda el cambio antes de confirmar.
                </Text>
              )}
              {suggested && (
                <GhostButton
                  label={"Iniciar " + when(suggested.start)}
                  onPress={() => setBuffer(String(suggested.buffer))}
                />
              )}
            </Card>
            {data.stock.inventoryMode !== "off" && start && <RequestSupplies result={supplies} />}
            <Details label={amount ? "Anticipo · $" + amount : "Registrar anticipo recibido"}>
              {paymentFields}
            </Details>
            {!customer && <Text style={s.small}>Selecciona el cliente que recibirá este pedido.</Text>}
            <PrimaryButton
              label="Revisar y confirmar"
              onPress={review}
              busy={busy}
              disabled={!customer || blocked || past || !!conflict || !slot || net === undefined}
            />
          </>
        ) : mode !== "detail" ? (
          <>
            {paymentFields}
            {refund ? (
              <PrimaryButton label={commercial ? "Revisar reembolso" : reason === "return" ? "Revisar devolución" : "Revisar ajuste"} onPress={review} busy={busy} />
            ) : (
              consistent && !total.cancelled ? (
                <CollectionButton amount={amount} balance={limit} busy={busy} register={register} />
              ) : (
                <FormError text="La venta cambió. Vuelve a abrirla para consultar el saldo." />
              )
            )}
          </>
        ) : (
          <>
            <Card>
              <Eyebrow>{total.cancelled ? "Venta cancelada" : "Entrega " + when(lines[0].delivery)}</Eyebrow>
              <Text style={s.text}>
                Subtotal {money(total.gross)} · Descuento {money(total.discount)}
              </Text>
              <Text style={s.title}>Total {money(total.net)}</Text>
              {!total.cancelled && (
                <>
                  <Text style={s.label}>
                    Recibido {money(total.received)} · Falta {money(total.due)}
                  </Text>
                  <Text style={s.text}>
                    {total.closed ? "Costo real" : "Costo previsto"} · {money(total.cost)}
                  </Text>
                  <Text style={s.label}>
                    {total.closed ? "Resultado real" : "Resultado previsto"} · {money(total.profit)}
                    {total.net > 0
                      ? " · " + ((total.profit * 100) / total.net).toFixed(1).replace(".", ",") + " %"
                      : ""}
                  </Text>
                </>
              )}
            </Card>
            {total.cancelled && lines.map(o=><CancellationDetail key={o.quote} order={o} />)}
            {!consistent && <FormError text="Los movimientos cambiaron. Cierra y actualiza la agenda." />}
            {!busy && pending && (
              <PurchaseRow
                icon="time-outline"
                title={
                  (pending.status === "preparing" ? "Terminar " : "Preparar ") +
                  pending.quantity +
                  " × " +
                  pending.product
                }
                hint={
                  unfinished.length === 1
                    ? "Es lo último que falta para entregar todo."
                    : "Quedan " + unfinished.length + " preparaciones para esta entrega."
                }
                onPress={() => open({ kind: "detail", order: pending })}
              />
            )}
            {consistent && !total.cancelled && (
              <>
                {total.due > 0 && (
                  <>
                    <PrimaryButton label={"Cobrar · " + money(total.due)} busy={busy} onPress={() => {
                      setAmount((total.due / 100).toFixed(2));
                      setMode("pay");
                    }} />
                    <PaymentAgreement
                      order={lines[0]}
                      balance={total.due}
                      today={data.cash?.today ?? today}
                      busy={busy}
                      save={(body) => void run(async () => {
                        await api("business/payment-due", session, body);
                        saved("balances");
                      })}
                    />
                  </>
                )}
                {lines.every((l) => l.status === "ready") && (
                  <DeliveryButton
                    label={deliveryAction(total.due, true)}
                    disabled={busy}
                    onPress={() =>
                      confirm(
                        deliveryAction(total.due, true),
                        customerName +
                          " · " +
                          lines.length +
                          " productos\n" +
                          deliveryBalance(total.due, lines[0].paymentDue),
                        "sale-status",
                        { status: "delivered", payments: entries.length },
                        lines.map((line, index) => ({
                          label: "Producto " + (index + 1),
                          value: line.quantity + " × " + line.product + (line.notes ? "\n" + line.notes : ""),
                        })),
                      )
                    }
                  />
                )}
                {total.received > 0 && (
                  <GhostButton
                    label="Corregir cobro o devolver dinero"
                    disabled={busy}
                    onPress={() => {
                      setReason("correction");
                      setMode("refund");
                    }}
                  />
                )}
              </>
            )}
            {lines.map((l) => (
              <Card key={l.quote}>
                <Eyebrow>
                  {labels[l.status]} · {money(l.sale)}
                </Eyebrow>
                <Text style={s.label}>
                  {l.quantity} × {l.product}
                </Text>
                <Text style={s.small}>Inicio {when(l.starts)}</Text>
                <GhostButton label={l.status==="confirmed" && data.activity==="preparations"?"Ver o modificar producto":"Ver preparación"} onPress={() => open({ kind: "detail", order: l })} />
              </Card>
            ))}
            {entries.map((e) => (
              <Card key={e.sequence}>
                <Eyebrow>
                  Movimiento {e.sequence} · {when(e.created)}
                </Eyebrow>
                <Text selectable style={s.label}>
                  {e.method === "transfer" ? "Transferencia" : "Efectivo"} · {money(e.cents)}
                  {e.commercial ? " · Reembolso definitivo" : e.correction ? " · Corrección" : e.correction === false ? " · Devolución" : ""}
                </Text>
                {!!e.reference && (
                  <Text selectable style={s.text}>
                    {e.reference}
                  </Text>
                )}
                <GhostButton
                  disabled={busy || !consistent}
                  label="Ver recibo"
                  onPress={() =>
                    setReceipt(paymentReceipt(data.shop.name, customerName ?? "", lines, entries, e))
                  }
                />
                {e.pictured && (
                  <GhostButton
                    disabled={busy}
                    label="Ver comprobante"
                    onPress={() =>
                      void run(async () =>
                        view(
                          (
                            await api<{ photo: string }>("business/sale-receipt", session, {
                              cart,
                              sequence: e.sequence,
                            })
                          ).photo,
                        ),
                      )
                    }
                  />
                )}
              </Card>
            ))}
            {consistent &&
              !total.cancelled &&
              !total.received &&
              lines.every((l) => l.status !== "delivered") && (
                <CancelPreparation orders={lines} busy={busy}
                  cancel={(usedPercent) =>
                    confirm(
                      "Cancelar venta",
                      "Se cancelarán todos los productos y se liberará la agenda." + (usedPercent === undefined ? " Los costos registrados se conservan." : " Uso en preparaciones en curso · " + usedPercent + " %."),
                      "sale-status",
                      {
                        status: "cancelled", usedPercent,
                        payments: entries.length,
                        previousStatuses: lines.map((l) => l.status),
                      },
                    )
                  }
                />
              )}
          </>
        )}
        <FormError text={error} />
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </>
  );
}
