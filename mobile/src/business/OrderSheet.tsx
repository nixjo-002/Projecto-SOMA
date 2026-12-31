import { storageOwner } from "./storageOwner";
import { orderDraftPayload, orderPreviewInput, priceKey, replaceDraftCost, type OrderQuote } from "./orderDraft";
import { DeliveryTimes } from "./DeliveryTimes";
import { AmendOrder } from "./AmendOrder";
import { Details } from "./Details";
import { CancelPreparation, CancellationDetail } from "./CancelPreparation";
import { CollectionButton } from "./CollectionButton";
import type { CollectionNotice } from "./collection";
import { quoteCosts } from "./quoteCosts";
import { OrderInstructions } from "./OrderInstructions";
import { deliveryAction, deliveryBalance } from "./handoff";
import { isCake, orderNotes, finishingDetails } from "./cake";
import { QuoteReference } from "./QuoteReference";
import { CakeSummary } from "./CakeSummary";
import { RequestSupplies, useRequestSupplies } from "./RequestSupplies";
import { availableDelivery, supplyWarning } from "./requestPlan";
import { PaymentAgreement } from "./PaymentAgreement";
import { ItemIcon } from "./ItemIcon";
import { AmountRow } from "./FinancialSummary";
import { contactDraft, initialContact, similarContacts } from "./orderCustomer";
import { correctionBalance } from "./paymentHistory";
import { RefundChoice, type RefundKind } from "./RefundChoice";
import { BusinessInput } from "./BusinessInput";
import { Choice } from "./Browse";
import { SaleSheet } from "./SaleSheet";
import { RunSheet, CostSummary } from "./RunSheet";
import { Result } from "./Result";
import { readText, writeText } from "../offline/files";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Text, View, type ScrollView, type TextInput } from "react-native";
import { api, ApiError, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, s } from "../member/ui";
import {
  DateField,
  Field,
  FormError,
  GhostButton,
  PrimaryButton,
  Segmented,
  Sheet,
} from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import { money, numberField, type Workshop } from "./model";
import {
  due,
  paid,
  labels,
  openOrder,
  when,
  previewSlot,
  overlaps,
  earlierSlot,
  laterDelivery,
  startsInPast,
  type Customer,
  type Order,
  type Status,
} from "./orders";

export type Task = LineTask | import("./sales").SaleTask;
type LineTask =
  | { kind: "create"; quote: OrderQuote; request?: import("./catalog").Inquiry }
  | { kind: "detail"; order: Order; prepare?: boolean }
  | { kind: "customer" };
type Props = {
  session: Session;
  data: Workshop;
  task: Task;
  close: () => void;
  refresh: () => Promise<void>;
  saved: (tab: string, notice?: CollectionNotice) => void;
};
type Mode = "run" | "plan" | "customer" | "create" | "detail" | "move" | "pay" | "refund";
const titles = {
  run: "Preparar pedido",
  plan: "Producción y costos",
  customer: "Nuevo cliente",
  create: "Cliente y entrega",
  detail: "Detalle del pedido",
  move: "Reprogramar",
  pay: "Registrar cobro",
  refund: "Corregir o devolver",
};
const actions: Partial<Record<Status, string>> = {
  preparing: "Iniciar preparación",
  ready: "Marcar listo",
  delivered: "Registrar entrega",
  cancelled: "Cancelar pedido",
};
export function OrderSheet(props: Props & { open: (task: Task) => void }) {
  if (props.task.kind === "sale") return <SaleSheet key={props.task.cart} {...props} task={props.task} />;
  const task = props.task;
  const key = task.kind === "create" ? task.quote.id : task.kind === "detail" ? task.order.quote : "";
  return <LineSheet key={task.kind + key} {...props} task={props.task} />;
}
function LineSheet({
  session,
  data,
  task,
  close,
  saved,
  refresh,
  open,
}: Omit<Props, "task"> & { task: LineTask; open: (task: Task) => void }) {
  const formRef = useRef<ScrollView>(null);
  const hourRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const bufferRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const [mode, setMode] = useState<Mode>(task.kind === "detail" && task.prepare ? "run" : task.kind);
  useMovementDraft(mode !== "detail");
  const order = task.kind === "detail" ? task.order : undefined;
  const [recalculated, setRecalculated] = useState<OrderQuote>();
  const quote = recalculated ?? (task.kind === "create" ? task.quote : undefined);
  const request = task.kind === "create" ? task.request : undefined;
  const customers = useMemo(
    () => data.customers.filter((c) => c.id !== data.shop.id || order?.customer === c.id),
    [data.customers, data.shop.id, order?.customer],
  );
  const initialName = request?.name ?? quote?.snapshot.client ?? "";
  const initialId = useMemo(
    () => initialContact(customers, quote?.snapshot.customer, initialName),
    [customers, quote?.snapshot.customer, initialName],
  );
  const [customer, setCustomer] = useState(initialId);
  const [creating, setCreating] = useState(initialId === "new");
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(request?.phone ?? "");
  const [notes, setNotes] = useState(request?.notes ?? quote?.snapshot.notes ?? "");
  const [color, setColor] = useState("");
  const [inscription, setInscription] = useState("");
  const cake = isCake(quote?.snapshot.recipe);
  const instructions = cake ? orderNotes(notes, color, inscription) : notes;
  const today = todayEcuador();
  const [day, setDay] = useState(order?.delivery.slice(0, 10) ?? request?.delivery.slice(0, 10) ?? quote?.snapshot.day ?? today);
  const [hour, setHour] = useState(order?.delivery.slice(11) ?? request?.delivery.slice(11) ?? "");
  const [buffer, setBuffer] = useState(String(order?.buffer ?? 0));
  const draftKey = quote ? "order-" + data.shop.id + "-" + quote.id : "";
  const localPrice = quote?.input ? priceKey(data.shop.id, quote.id) : undefined;
  const storedPrice = useRef<OrderQuote | undefined>(undefined);
  const userId = storageOwner(session);
  const [reading, read] = useState(!!draftKey);
  const [recovery, report] = useState("");
  const erased = useRef(false);
  const initialDraft = useRef({
    customer,
    creating,
    name,
    phone,
    notes,
    color,
    inscription,
    day,
    hour,
    buffer,
  });
  useEffect(() => {
    if (!draftKey) return;
    let live = true;
    void readText(userId, draftKey, true)
      .then((raw) => {
        if (!raw || !live) return;
        const draft = JSON.parse(raw) as typeof initialDraft.current;
        if (
          !Object.keys(initialDraft.current).every(
            (k) =>
              typeof draft[k as keyof typeof draft] === typeof initialDraft.current[k as keyof typeof draft],
          )
        )
          throw Error();
        setCustomer(draft.customer);
        setCreating(draft.creating);
        setName(draft.name);
        setPhone(draft.phone);
        setNotes(draft.notes);
        setColor(draft.color);
        setInscription(draft.inscription);
        setDay(draft.day);
        setHour(draft.hour);
        setBuffer(draft.buffer);
        report("Recuperamos tu borrador. Comprueba la entrega antes de reservar.");
      })
      .catch(() => {
        if (live) report("No se pudo recuperar el borrador.");
      })
      .finally(() => {
        if (live) read(false);
      });
    return () => {
      live = false;
    };
  }, [draftKey, userId]);
  const persist = useRef<() => void>(() => {});
  useEffect(() => {
    if (!draftKey || reading) return;
    const raw = orderDraftPayload(!!localPrice, initialDraft.current, {
      customer,
      creating,
      name,
      phone,
      notes,
      color,
      inscription,
      day,
      hour,
      buffer,
    });
    let written = false;
    persist.current = () => {
      if (erased.current || written) return;
      written = true;
      // La foto y el precio no cambian al escribir los datos de entrega.
      if (localPrice && quote && storedPrice.current !== quote) {
        storedPrice.current = quote;
        void writeText(userId, localPrice, JSON.stringify(quote)).catch(() => {
          storedPrice.current = undefined;
          report("No se pudo guardar el precio en el teléfono.");
        });
      }
      void writeText(userId, draftKey, raw).catch(() =>
        report("No se pudo guardar el borrador en el teléfono."),
      );
    };
    const timer = setTimeout(() => persist.current(), 350);
    return () => clearTimeout(timer);
  }, [
    draftKey,
    localPrice,
    quote,
    userId,
    reading,
    customer,
    creating,
    name,
    phone,
    notes,
    color,
    inscription,
    day,
    hour,
    buffer,
  ]);
  useEffect(() => () => persist.current(), []);
  function clearDraft() {
    if (!draftKey) return;
    erased.current = true;
    if (localPrice) void writeText(userId, localPrice, null).catch(() => report("No se pudo limpiar el precio."));
    void writeText(userId, draftKey, null).catch(() => report("No se pudo limpiar el borrador."));
  }
  const [amount, setAmount] = useState("");
  const [chosenMethod, setMethod] = useState<"cash" | "transfer">("cash");
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [amending, amend] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState("");
  const {contact, error: contactError} = useMemo(() => contactDraft(name, phone), [name, phone]);
  const adding = !!quote && creating;
  const matches = useMemo(
    () => adding ? similarContacts(customers, contact) : [],
    [adding, customers, contact],
  );
  const selectedId = order?.customer ?? customer;
  const selected = useMemo(() => customers.find((c) => c.id === selectedId), [customers, selectedId]);
  const q = quote?.snapshot;
  const estimate = useMemo(() => q && quoteCosts(q), [q]);
  const product = q
    ? q.quantity + " × " + q.product.name
    : order
      ? order.quantity + " × " + order.product
      : "";
  const minutes = order
    ? (Date.parse(order.finishes + ":00Z") - Date.parse(order.starts + ":00Z")) / 60000
    : (q?.minutes ?? 0);
  const pickup = mode === "move" && !!order && order.status !== "confirmed";
  const slot = useMemo(
    () => pickup ? previewSlot(day, hour, 0, "0") : previewSlot(day, hour, minutes, buffer),
    [pickup, day, hour, minutes, buffer],
  );
  const conflict = useMemo(
    () => slot && !pickup ? data.orders.find((o) => o.quote !== order?.quote && overlaps(slot, o)) : undefined,
    [slot, pickup, data.orders, order?.quote],
  );
  const closed = data.closedDays?.includes(day);
  const blocked = !!closed && !!(request || order?.webRequest);
  const editingSlot = mode === "create" || mode === "move";
  const past = editingSlot && !!slot && startsInPast(slot);
  const suggested =
    editingSlot && slot && conflict && !past && !blocked
      ? earlierSlot(slot, data.orders, order?.quote)
      : null;
  const alternative =
    editingSlot && slot && (past || conflict || blocked) && !suggested
      ? request || order?.webRequest
        ? availableDelivery(slot, data.orders, data.closedDays ?? [], order?.quote)
        : laterDelivery(slot, data.orders, order?.quote)
      : null;
  const start = request && q && slot && !past && !blocked && !conflict ? slot.starts : undefined;
  const supplies = useRequestSupplies(data, start, q);
  const [attempted, setAttempted] = useState(false);
  const invalidBuffer = !pickup && (!/^\d+$/.test(buffer) || Number(buffer) > 1440);
  const plan = order
    ? (data.quotes.find((q) => q.id === order.quote)?.snapshot ?? data.olderPlans?.[order.quote])
    : undefined;
  const refund = mode === "refund";
  const [reason, setReason] = useState<RefundKind>("correction");
  const productionFinished = order && !order.production?.counter &&
    (order.status === "ready" || order.status === "delivered");
  const deliveredRefund = refund && order?.status === "delivered";
  const commercial = deliveredRefund && reason === "commercial";
  const adjustment = refund && reason === "correction" ? correctionBalance(order?.entries ?? [], chosenMethod) : undefined;
  const method = adjustment?.method ?? chosenMethod;
  const limit = adjustment?.limit ?? (order ? (refund ? paid(order) : due(order)) : 0);
  function change(m: Mode) {
    setReason("correction");
    setMode(m);
    setError("");
    setAmount(m === "pay" && order ? (due(order) / 100).toFixed(2) : "");
  }
  function back() {
    if (
      mode === "create" &&
      (localPrice || customer !== initialId || name !== initialName || phone !== (request?.phone ?? "") ||
        hour !== (request?.delivery.slice(11) ?? "") ||
        day !== (request?.delivery.slice(0, 10) ?? quote?.snapshot.day ?? today) ||
        buffer !== "0" ||
        color || inscription || notes !== (request?.notes ?? quote?.snapshot.notes ?? ""))
    ) {
      Keyboard.dismiss();
      setDialog({
        title: "¿Salir del pedido?",
        message: localPrice
          ? "Puedes retomarlo desde Tomar pedido en este teléfono. La entrega aún no está reservada."
          : "Puedes retomarlo desde esta cotización en tu teléfono. La entrega todavía no está reservada.",
        tone: "danger",
        actions: [
          { label: "Seguir editando", tone: "cancel" },
          { label:"Conservar borrador",onPress:()=>{persist.current();close();}},
          { label: "Descartar borrador", tone: "danger", onPress: ()=>{clearDraft();close();} },
        ],
      });
    } else if (mode === task.kind || (mode === "run" && task.kind === "detail" && task.prepare)) close();
    else change(task.kind);
  }
  async function send(path: string, body: unknown, notice?: CollectionNotice) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id?: string; repeated?: boolean }>("business/" + path, session, body);
      if(path==="orders")clearDraft();
      if (notice) {
        saved("order", { ...notice, repeated: result.repeated });
        return;
      }
      if (result.repeated) {
        setDialog({
          title: "Movimiento ya registrado",
          message: "No se volvió a registrar el importe. Revisa el saldo actualizado.",
          actions: [{ label: "Ver pedidos", onPress: () => saved("order") }],
        });
        return;
      }
      saved(path === "customers" ? "customer" : path === "payment-due" ? "balances" : "order");
    } catch (e) {
      if (path === "orders" && quote?.input && e instanceof ApiError && e.status === 409 &&
          (e.code === "QUOTE_COST_CHANGED" || e.message.startsWith("Cambió el costo"))) {
        try {
          const snapshot = await api<OrderQuote["snapshot"]>("business/quotes", session, orderPreviewInput(quote));
          setRecalculated(replaceDraftCost(quote, snapshot));
        } catch (error) {
          setError(error instanceof Error ? error.message : "No se pudo actualizar el costo. Inténtalo de nuevo.");
        }
        return;
      }
      setError(e instanceof ApiError && e.status===0 && !session.offline
        ? "Se perdió la conexión. Actualiza los pedidos para comprobar si se guardó antes de repetir."
        : e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function review(
    title: string,
    message: string,
    path: string,
    body: unknown,
    danger = false,
    details?: SomaDialogSpec["details"],
    note?: string,
  ) {
    Keyboard.dismiss();
    setDialog({
      details,
      note,
      title,
      message,
      tone: danger ? "danger" : "forest",
      actions: [
        { label: "Volver", tone: "cancel" },
        { label: title, tone: danger ? "danger" : "primary", onPress: () => void send(path, body) },
      ],
    });
  }
  const reviewOrder = !!order || !!request || !!closed || (q?.profit ?? 0) < 0;
  function schedule() {
    setAttempted(true);
    setError("");
    const recipient = adding ? contact : selected;
    if (!recipient || (adding && contactError)) {
      Keyboard.dismiss();
      formRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (!slot) {
      (invalidBuffer ? bufferRef : hourRef).current?.focus();
      return;
    }
    if (blocked) return setError("Elige otra fecha para este pedido web.");
    if (pickup && order && (slot.delivery < order.finishes || slot.delivery === order.delivery)) {
      setError("Elige otra hora de entrega a partir del fin de preparación.");
      return;
    }
    if (startsInPast(slot) || conflict) {
      setError("Revisa el horario de producción antes de continuar.");
      Keyboard.dismiss();
      return;
    }
    if (!order && instructions.length > 500) {
      setError("Acorta las indicaciones en " + (instructions.length - 500) + " caracteres.");
      return;
    }
    const common = { delivery: slot.delivery, buffer: pickup ? 0 : Number(buffer) };
    const creation = {
      ...common, quote: quote?.id, newQuote: quote?.input, inquiry: request?.id, customer: adding ? "new" : customer,
      newCustomer: adding ? contact : undefined, notes: instructions,
    };
    if (quote && !reviewOrder) {
      Keyboard.dismiss();
      return void send("orders", creation);
    }
    const message = recipient.name + " · " + product;
    const details = [
      ...(adding ? [{ label: "Nuevo cliente", value: recipient.name }] : []),
      ...(recipient.phone ? [{label:"Teléfono", value:recipient.phone}] : []),
      ...(pickup && order ? [{label: "Entrega anterior",value: when(order.delivery)}] : [
        { label: "Inicio de producción", value: when(slot.starts) },
        { label: "Fin de producción", value: when(slot.finishes) },
      ]),
      { label: "Entrega", value: when(slot.delivery) },
      ...(!order ? finishingDetails(instructions, q) : []),
      { label: "Total", value: money(q?.sale ?? order!.sale), highlight: true },
    ];
    if (order)
      review(
        "Reprogramar pedido",
        message,
        "reschedule",
        {
          ...common,
          pickupOnly: pickup,
          previous: order.delivery,
          previousBuffer: pickup ? 0 : order.buffer,
          quote: order.quote,
        },
        false,
        details,
      );
    else
      review(
        "Confirmar pedido",
        message,
        "orders",
        creation,
        false,
        details,
        (request ? (data.stock.inventoryMode === "off" ? "" : supplyWarning(supplies)) : "") + "Se reservará la franja. Los cobros se registran aparte.",
      );
  }
  function reviewRefund(o: Order) {
    try {
      const cents = numberField(amount, "Importe", true, 1, 100000000000);
      if (cents > limit) throw new Error("El máximo es " + money(limit) + ".");
      review(
        commercial ? "Confirmar reembolso definitivo" : reason === "return" ? "Confirmar devolución" : "Confirmar ajuste",
        [selected?.name, product].filter(Boolean).join(" · "),
        "collections",
        {
          quote: o.quote,
          sequence: o.entries.length + 1,
          cents: -cents,
          commercial,
          correction: commercial ? undefined : reason === "correction",
          method,
        },
        true,
        [
          { label: commercial || reason === "return" ? "A devolver" : "A descontar del cobro", value: money(cents), highlight: true },
          { label: "Medio de pago", value: method === "cash" ? "Efectivo" : "Transferencia" },
          {
            label: "Saldo posterior",
            value: money(commercial ? due(o) : due(o) + cents),
          },
        ],
        commercial ? "Este reembolso reduce el total de la venta." : reason === "return" ? "Devuelves este dinero al cliente. El importe volverá a estar pendiente." : "El ajuste quedará en el historial y el importe volverá a estar pendiente.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function advance(o: Order, status: Status, usedPercent?:number) {
    const body = { usedPercent,
      quote: o.quote, status, previousStatus: o.status, previousDelivery: o.delivery, payments: o.entries.length,
    };
    if (status === "ready" || (status === "delivered" && due(o) === 0 && !o.cart)) {
      return void send("status", body);
    }
    review(
      status === "delivered" ? deliveryAction(due(o)) : actions[status]!,
      selected?.name +
        " · " +
        product +
        "\n" +
        when(o.delivery) +
        "\n" +
        (status === "cancelled"
          ? usedPercent !== undefined ? "Se cancelará la preparación con " + usedPercent + " % de uso indicado." : o.production
            ? "Se libera la franja. Los movimientos anteriores se conservan."
            : "Se libera la franja y se conserva el historial."
          : status === "delivered"
            ? deliveryBalance(due(o), o.paymentDue)
            : "Nuevo estado · " + labels[status]),
      "status",
      body,
      status === "cancelled",
      status === "cancelled" ? undefined : finishingDetails(o.notes, plan),
    );
  }
  const contactFields = (<>
            <Field label="Nombre del cliente">
              <BusinessInput
                accessibilityLabel="Nombre del cliente"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => phoneRef.current?.focus()}
                value={name}
                onChangeText={setName}
                maxLength={90}
              />
            </Field>
            <Field label="Teléfono (opcional)">
              <BusinessInput
                ref={phoneRef}
                accessibilityLabel="Teléfono"
                value={phone}
                keyboardType="phone-pad"
                onChangeText={setPhone}
                maxLength={20}
              />
            </Field>
  </>);
  if(reading)return <Sheet visible title="Pedido" onClose={close}><Text style={s.small}>Buscando borrador…</Text></Sheet>;
  if (amending && order && plan) return <AmendOrder order={order} plan={plan} data={data} session={session} close={close} back={()=>amend(false)} saved={()=>saved("order")} />;
  if (mode === "run" && order)
    return (
      <RunSheet
        refresh={refresh}
        session={session}
        data={data}
        order={order}
        plan={plan}
        close={close}
        back={task.kind === "detail" && task.prepare ? undefined : back}
        saved={() => saved(task.kind === "detail" && task.prepare ? "order/work" : "order")}
      />
    );
  return (
    <>
      <Sheet
        scrollRef={formRef}
        visible
        pageKey={mode}
        title={mode === "detail" && order?.production?.counter ? "Detalle de la venta" : titles[mode]}
        subtitle={mode === "customer" ? data.shop.name : mode === "create" ? undefined : product}
        busy={busy}
        onClose={mode === "create" ? back : close}
        onBack={mode !== task.kind ? back : undefined}
      >
        {!!recovery && <Text style={s.small}>{recovery}</Text>}
        {mode === "customer" && (
          <>
            {contactFields}
            <PrimaryButton
              label="Guardar cliente"
              busy={busy}
              disabled={!name.trim()}
              onPress={() => {
                if (contactError) return setError(contactError);
                void send("customers", contact);
              }}
            />
          </>
        )}
        {(mode === "create" || mode === "move") && (
          <>
            {quote && (
              <>
                <View style={s.row}>
                  <ItemIcon name={quote.snapshot.product.name} icon={quote.snapshot.product.icon} size={52} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.label}>{product}</Text>
                    <Text style={s.small}>{minutes} min de producción</Text>
                  </View>
                  <Text style={[s.label, { maxWidth: "45%" }]}>{money(quote.snapshot.sale)}</Text>
                </View>
                <QuoteReference q={quote.snapshot} id={quote.id} session={session} photo={quote.input?.photo} />
                {quote.snapshot.simulation && (
                  <Text style={s.small}>
                    Cotización guardada · {quote.snapshot.quantity} × {money(quote.snapshot.price)}
                    {quote.snapshot.simulation.discount
                      ? " · Descuento del " + quote.snapshot.simulation.discount + " % incluido"
                      : ""}
                  </Text>
                )}
                {estimate?.partial ? (
                  <Text style={s.small}>
                    Quedan {quote.snapshot.spare} {quote.snapshot.spare === 1 ? "porción" : "porciones"}.
                    {quote.snapshot.profit < 0 ? " Si se pierde el resto, la pérdida es " + money(-quote.snapshot.profit) + "." : ""}
                  </Text>
                ) : quote.snapshot.profit < 0 && (
                  <Text style={s.fine}>Pérdida prevista de {money(-quote.snapshot.profit)}</Text>
                )}
                {request && (
                  <Card>
                    <Eyebrow>Solicitud web</Eyebrow>
                    <Text style={s.label}>
                      {request.name} · {request.phone}
                    </Text>
                    <Text style={s.text}>
                      {estimate?.partial ? "Si aprovechas el resto · " : ""}Costo {money(estimate?.cost ?? quote.snapshot.cost)} · Resultado {money(estimate?.profit ?? quote.snapshot.profit)}
                    </Text>
                    <Text style={s.small}>
                      El enlace de {request.name} mostrará el estado y la fecha de este pedido. Verifica que
                      el cliente sea el correcto.
                    </Text>
                  </Card>
                )}
                <Text style={s.label}>¿Para quién es el pedido?</Text>
                {customers.length > 0 && (
                  <Segmented
                    adaptive
                    value={creating ? "new" : "existing"}
                    options={[{value:"existing",label:"Mis clientes"},{value:"new",label:"Nuevo cliente"}]}
                    onChange={(key) => {setCreating(key==="new");setAttempted(false);setError("");}}
                  />
                )}
                {adding ? (
                  <>
                    {contactFields}
                    {attempted && !!contactError && <FormError text={contactError} />}
                    {matches.length > 0 && (
                      <>
                        <Text style={s.label}>¿Ya está en tus clientes?</Text>
                        <Choice hint="Buscar coincidencia" items={matches.map((c)=>({key:c.id,label:c.name+(c.phone?" · "+c.phone:"")}))}
                          selected="" onPick={(id)=>{setCustomer(id);setCreating(false);setError("");}} />
                      </>
                    )}
                    <Text style={s.small}>El contacto se guardará cuando confirmes el pedido.</Text>
                  </>
                ) : (
                  <>
                    <CustomerChoice customers={customers} selected={customer} onPick={setCustomer} />
                    {attempted && !selected && <FormError text="Elige un cliente o toca Nuevo cliente." />}
                  </>
                )}
              </>
            )}
            <Field label="Entrega · Ecuador continental">
              <DateField
                key={day}
                value={day}
                onChange={(v) => {
                  setDay(v);
                  setError("");
                }}
                today={today}
                min={today}
              />
            </Field>
            {closed && (
              <Text accessibilityRole="alert" style={s.text}>
                {blocked
                  ? "Este día está bloqueado para entregas web. Elige otra fecha."
                  : "Este día está bloqueado en tu tienda. Confirma tu disponibilidad antes de aceptar este pedido manual."}
              </Text>
            )}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              <View style={{ flexBasis: 126, flexGrow: 1 }}>
                <Field label="Hora de entrega (24 h)">
                  <BusinessInput
                    ref={hourRef}
                    invalid={attempted && !slot && !invalidBuffer}
                    accessibilityLabel="Hora de entrega"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => bufferRef.current?.focus()}
                    placeholder="Ej. 16:30"
                    keyboardType="number-pad"
                    selectTextOnFocus
                    value={hour}
                    onChangeText={(v) => {
                      setHour(v.replace(/^(\d{2})(\d{2})$/, "$1:$2"));
                      setError("");
                    }}
                    maxLength={5}
                  />
                </Field>
              </View>
              {!pickup && <View style={{ flexBasis: 126, flexGrow: 1 }}>
                <Field label="Tiempo extra (min)">
                  <BusinessInput
                    ref={bufferRef}
                    accessibilityLabel="Minutos entre producción y entrega"
                    invalid={attempted && invalidBuffer}
                    selectTextOnFocus
                    returnKeyType={quote ? "next" : "done"}
                    submitBehavior={quote ? "submit" : "blurAndSubmit"}
                    onSubmitEditing={quote ? () => notesRef.current?.focus() : undefined}
                    value={buffer}
                    onChangeText={(v) => {
                      setBuffer(v);
                      setError("");
                    }}
                    keyboardType="number-pad"
                  />
                </Field>
              </View>}
            </View>
            <DeliveryTimes
              day={day}
              hour={hour}
              minutes={minutes}
              buffer={buffer}
              orders={data.orders}
              closedDays={data.closedDays}
              moving={order}
              pickup={pickup}
              select={(date, time) => {
                setDay(date);
                setHour(time);
                setError("");
              }}
            />
            {pickup && order ? <Text style={s.small}>Solo cambia la entrega. Se conservan los cobros y la preparación, que termina el {when(order.finishes)}.</Text> : <Text style={s.small}>
              Tiempo extra para empacar o entregar. Déjalo en 0 si no lo necesitas.
            </Text>}
            {attempted && !slot && (
              <Text style={s.fine} accessibilityRole="alert">
                {invalidBuffer
                  ? "Usa de 0 a 1440 minutos de tiempo extra."
                  : "Escribe una hora válida, por ejemplo 16:30 o 1630."}
              </Text>
            )}
            {slot && (
              <View style={{ gap: 8 }}>
                <View style={s.divider} />
                {!pickup && <AmountRow label="Inicio de producción" value={when(slot.starts)} />}
                {!pickup && <AmountRow label="Fin de producción" value={when(slot.finishes)} />}
                {past ? (
                  <Text style={s.fine} accessibilityRole="alert">
                    {pickup ? "Elige una hora futura para la entrega." : "La producción tendría que empezar en el pasado. Elige una entrega posterior."}
                  </Text>
                ) : (
                  conflict && (
                    <Text style={s.fine} accessibilityRole="alert">
                      Coincide con {conflict.product} de {when(conflict.starts)} a {when(conflict.finishes)}.
                    </Text>
                  )
                )}
                {suggested && (
                  <GhostButton
                    label={"Empezar antes · " + when(suggested.start)}
                    onPress={() => {
                      setBuffer(String(suggested.buffer));
                      setError("");
                    }}
                  />
                )}
                {alternative && (
                  <GhostButton
                    label={"Entregar el " + when(alternative)}
                    onPress={() => {
                      Keyboard.dismiss();
                      setDay(alternative.slice(0, 10));
                      setHour(alternative.slice(11));
                      setError("");
                    }}
                  />
                )}
              </View>
            )}
            {data.stock.inventoryMode !== "off" && start && <RequestSupplies result={supplies} />}
            {request && slot && slot.delivery !== request.delivery && (
              <Text style={s.small}>
                El cliente pidió {when(request.delivery)}. Acuerda el cambio antes de confirmar.
              </Text>
            )}
            {cake && (
              <>
                <Eyebrow>Solo para este pedido</Eyebrow>
                <Field label="Colores y decoración">
                  <BusinessInput
                    accessibilityLabel="Colores y decoración"
                    value={color}
                    onChangeText={setColor}
                    maxLength={160}
                    placeholder="Rosas lilas y mariposas doradas"
                  />
                </Field>
                <Field label="Mensaje exacto en la torta">
                  <BusinessInput
                    accessibilityLabel="Mensaje exacto en la torta"
                    value={inscription}
                    onChangeText={setInscription}
                    maxLength={140}
                    placeholder="Feliz cumpleaños, Ana"
                  />
                </Field>
                <Text style={s.small}>
                  Estas indicaciones no cambian el precio. Para cobrar un adorno, usa «Añadir un detalle con costo» al cotizar.
                </Text>
              </>
            )}
            {quote && (
              <Field
                label="Entrega, dirección o indicaciones"
                hint={cake ? instructions.length + " de 500 caracteres en total" : undefined}
              >
                <BusinessInput
                  multiline
                  ref={notesRef}
                  accessibilityLabel="Indicaciones"
                  maxLength={500}
                  value={notes}
                  onChangeText={setNotes}
                />
              </Field>
            )}
            {instructions.length > 500 && (
              <FormError
                text={"Acorta las indicaciones en " + (instructions.length - 500) + " caracteres."}
              />
            )}
            {quote?.previousCost !== undefined && (
              <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
                <Text style={s.label}>
                  El costo de la tanda cambió de {money(quote.previousCost)} a {money(quote.snapshot.cost)}
                </Text>
                <Text style={s.text}>
                  El total del cliente sigue en {money(quote.snapshot.sale)}.{" "}
                  {quote.snapshot.profit < 0 ? "Pérdida" : "Ganancia"} de la tanda · {money(Math.abs(quote.snapshot.profit))}.
                  {" "}Revisa el cambio antes de guardar.
                </Text>
              </View>
            )}
            {!reviewOrder && slot && quote && (
              <Text style={s.label}>
                Entrega · {when(slot.delivery)} · {money(quote.snapshot.sale)}
                {"\n"}El cobro se registra aparte.
              </Text>
            )}
            <PrimaryButton
              label={pickup ? "Revisar nueva entrega" : reviewOrder ? "Revisar pedido" : "Guardar pedido"}
              busy={busy}
              disabled={!!conflict || past || blocked || instructions.length > 500}
              onPress={schedule}
            />
          </>
        )}
        {mode === "plan" && plan && <Result q={plan} />}
        {mode === "detail" && order && (
          <>
            <Eyebrow>{labels[order.status]}</Eyebrow>
            <Text style={s.title}>
              {order.production?.counter ? order.quantity + " × " + order.product : selected?.name}
            </Text>
            {!!selected?.phone && <Text style={s.text}>{selected.phone}</Text>}
            <View style={{ gap: 8 }}>
              {[
                ["Entrega", when(order.delivery)],
                ...(order.pickupHistory?.length ? [["Entrega original", when(order.pickupHistory[0])]] : []),
                ...(order.production?.counter || productionFinished
                  ? []
                  : [
                      ["Inicio", when(order.starts)],
                      ["Fin de producción", when(order.finishes)],
                    ]),
              ].map(([label, value]) => (
                <View
                  key={label}
                  style={[s.row, { flexWrap: "wrap", justifyContent: "space-between", rowGap: 2 }]}
                >
                  <Text style={s.text}>{label}</Text>
                  <Text style={s.label}>{value}</Text>
                </View>
              ))}
            </View>
            {(order.status === "confirmed" || order.status === "preparing") && (
              <PrimaryButton
                label={
                  order.status === "confirmed"
                    ? "Preparar pedido"
                    : order.production
                      ? "Terminar preparación"
                      : "Marcar listo"
                }
                busy={busy}
                onPress={() =>
                  order.status === "confirmed" || order.production ? change("run") : advance(order, "ready")
                }
              />
            )}
            {!productionFinished && <CakeSummary quote={plan} />}
            <QuoteReference q={plan} id={order.quote} session={session} />
            <OrderInstructions notes={order.notes} />
            {order.cart && (
              <GhostButton
                label="Ver pedido completo y cobro"
                onPress={() => open({ kind: "sale", cart: order.cart! })}
              />
            )}
            {order.status === "ready" &&
              !order.cart &&
              (due(order) > 0 ? (
                <>
                  <PrimaryButton
                    label={"Cobrar · " + money(due(order))}
                    onPress={() => change("pay")}
                    busy={busy}
                  />
                  <GhostButton
                    label={deliveryAction(due(order))}
                    onPress={() => advance(order, "delivered")}
                    disabled={busy}
                  />
                </>
              ) : (
                <PrimaryButton
                  label={deliveryAction(0)}
                  onPress={() => advance(order, "delivered")}
                  busy={busy}
                />
              ))}
            <Card>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                {[
                  ["Total", money(order.sale)],
                  ["Recibido", money(paid(order))],
                ].map(([label, value]) => (
                  <View key={label} style={{ flexGrow: 1, gap: 3 }}>
                    <Text style={s.small}>{label}</Text>
                    <Text style={s.label}>{value}</Text>
                  </View>
                ))}
              </View>
              <View style={s.divider} />
              <Text style={s.title}>
                {order.status === "cancelled"
                  ? "Cancelado"
                  : due(order)
                    ? "Por cobrar " + money(due(order))
                    : order.sale === 0 && order.entries.some((e) => e.commercial)
                      ? "Reembolsado"
                      : "Pagado"}
              </Text>
              {order.entries.map((e) => (
                <Text key={e.sequence} style={s.small}>
                  {when(e.created)} · {e.method === "cash" ? "Efectivo" : "Transferencia"} · {money(e.cents)}
                  {e.commercial ? " · Reembolso definitivo" : e.correction ? " · Corrección" : e.correction === false ? " · Devolución" : ""}
                </Text>
              ))}
              {!order.cart && due(order) > 0 && (
                <>
                  {order.status !== "ready" &&
                    (openOrder(order) ? (
                      <GhostButton
                        label={paid(order) ? "Cobrar" : "Cobrar anticipo o saldo"}
                        onPress={() => change("pay")}
                        disabled={busy}
                      />
                    ) : (
                      <PrimaryButton label="Cobrar" onPress={() => change("pay")} busy={busy} />
                    ))}
                  <PaymentAgreement
                    order={order}
                    balance={due(order)}
                    today={data.cash?.today ?? today}
                    busy={busy}
                    save={(body) => void send("payment-due", body)}
                  />
                </>
              )}
              {!order.cart && paid(order) > 0 && (
                <GhostButton label="Corregir cobro o devolver dinero" onPress={() => change("refund")} disabled={busy} />
              )}
            </Card>
            {productionFinished && (
              <Details label="Detalles de la preparación">
                <CakeSummary quote={plan} />
                <Text style={s.text}>Inicio previsto · {when(order.starts)}</Text>
                <Text style={s.text}>Fin previsto · {when(order.finishes)}</Text>
              </Details>
            )}
            {plan && (
              <GhostButton
                label={order.cart ? "Ver cotización antes del descuento" : "Ver tandas, costos y compras"}
                onPress={() => change("plan")}
              />
            )}
            {order.production?.counter && order.production.result ? (
              <View style={{ gap: 8 }}>
                <AmountRow
                  label={order.production.counter === "stock" ? "Del inventario" : "Venta directa"}
                  value={money(order.production.result.reused)}
                />
                <AmountRow label="Empaque" value={money(order.production.result.packaging)} />
                <AmountRow
                  label={order.sale < order.production.result.total ? "Pérdida" : "Ganancia"}
                  value={money(Math.abs(order.sale - order.production.result.total))}
                />
              </View>
            ) : (
              order.production?.result && (
                <CostSummary
                  extraPaid={data.cash?.entries.reduce((sum,e) => e.extraQuote === order.quote ? sum + e.cents : sum,0)}
                  result={{ ...order.production.result, profit: order.sale - order.production.result.total }}
                  cancelled={order.status === "cancelled"}
                />
              )
            )}
            {plan && data.activity==="preparations" && openOrder(order) && <GhostButton label={order.status==="confirmed"?"Modificar pedido":"Editar indicaciones"} disabled={busy} onPress={()=>amend(true)} />}
            {!!order.changes?.length && <Details label="Historial de cambios">
              {order.changes.map((change,i)=><Text key={i} style={s.text}>{change.at} · Antes · {change.quantity} × {change.name} · {money(change.sale)} · {data.customers.find(c=>c.id===change.customer)?.name} {change.notes}</Text>)}
            </Details>}
            <CancellationDetail order={order} />
            {!order.cart && openOrder(order) && (
              <GhostButton label={order.status === "confirmed" ? "Reprogramar" : "Cambiar entrega"} onPress={() => change("move")} disabled={busy} />
            )}
            {!order.cart &&
              openOrder(order) &&
              (paid(order) > 0 ? (
                <Text style={s.small}>
                  Para cancelar, devuelve primero el importe recibido y registra la devolución.
                </Text>
              ) : (
                <CancelPreparation orders={[order]} busy={busy} cancel={v => advance(order,"cancelled",v)} />
              ))}
          </>
        )}
        {(mode === "pay" || refund) && order && (
          <>
            <Text style={s.label}>
              {selected?.name} · {adjustment ? "Disponible para corregir" : refund ? "Recibido" : "Por cobrar"} {money(limit)}
            </Text>

            {refund && <RefundChoice delivered={deliveredRefund} value={reason} select={setReason} />}
            <Field label={refund ? "Importe (USD)" : "Importe recibido (USD)"}>
              <BusinessInput
                selectTextOnFocus
                accessibilityLabel="Importe"
                keyboardType="decimal-pad"
                value={amount}
                editable={!busy}
                onChangeText={(text) => { setAmount(text); setError(""); }}
              />
            </Field>
            {(refund || amount !== (limit / 100).toFixed(2)) && (
              <GhostButton disabled={busy} label={"Usar " + money(limit)} onPress={() => {
                setAmount((limit / 100).toFixed(2));
                setError("");
              }} />
            )}
            {adjustment && !adjustment.mixed ? (
        <Text style={s.text}>Cobro original · {method === "cash" ? "Efectivo" : "Transferencia"}</Text>
      ) : (<Segmented
              adaptive
              value={method}
              onChange={(next) => { if (!busy) setMethod(next); }}
              options={[
                { value: "cash", label: "Efectivo" },
                { value: "transfer", label: "Transferencia" },
              ]}
            />)}
            {refund ? (
              <PrimaryButton busy={busy} label={commercial ? "Revisar reembolso" : reason === "return" ? "Revisar devolución" : "Revisar ajuste"} onPress={() => reviewRefund(order)} />
            ) : (
              <CollectionButton amount={amount} balance={limit} busy={busy} register={(cents) => {
                const sequence = order.entries.length + 1;
                void send("collections", { quote: order.quote, sequence, cents, method, commercial: false },
                  { target: { quote: order.quote }, sequence, cents, method });
              }} />
            )}
          </>
        )}
        {!!error && <FormError text={error} />}
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}

const CustomerChoice = memo(function CustomerChoice({
  customers, selected, onPick,
}: {
  customers: Customer[];
  selected: string;
  onPick: (id: string) => void;
}) {
  const items = useMemo(() => customers.map((c) => ({
    key: c.id,
    label: c.name + (c.phone ? " · " + c.phone : ""),
  })), [customers]);
  return (
    <Choice
      hint="Buscar cliente o teléfono"
      collapsedLabel={customers.length > 2 ? "Elegir cliente" : undefined}
      items={items}
      selected={selected}
      onPick={onPick}
    />
  );
});
