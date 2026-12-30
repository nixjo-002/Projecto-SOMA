import type { PurchaseReceipt } from "./receivedStock";
import { expiryWindow } from "./dailyBrief";
import { OpeningSheet } from "./OpeningSheet";
import { PurchaseRow } from "./PurchaseRow";
import { InvoiceSheet } from "./InvoiceSheet";
import { stockAmount } from "./purchaseReview";
import { initialPayment, PurchasePaymentFields } from "./PurchasePaymentFields";
import { Editor } from "./Editor";
import { Details } from "./Details";
import { SupplyForm } from "./SupplyOrdersPanel";
import { pending, type SupplyOrder, splitPurchase } from "./supplyOrders";
import { ReplenishmentPanel } from "./ReplenishmentPanel";
import { expired, horizon, replenishment } from "./replenishment";
import { todayEcuador } from "../member/finance/input";
import { Amount } from "./MoneyRows";
import { ItemAction } from "./ItemAction";
import { PanelSummary, QuickAction } from "./PanelSummary";
import { brand, space } from "../brand";
import { BusinessInput } from "./BusinessInput";
import { currentIds } from "./offerHistory";
import { ItemIcon } from "./ItemIcon";
import { Choice, Browse } from "./Browse";
import { useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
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
import { useMovementDraft } from "../updateAccess";
import { money, numberField, type Offer, type Workshop } from "./model";
import { purchaseFields, lastPurchases, stockId, stockGroups, purchaseBalance, stockValue, purchaseTotals, rawAmount, type Lot } from "./inventory";

type Props = { data: Workshop; session: Session; refresh: () => void };
const labels = {
  opening: "Inventario inicial",
  count: "Recuento físico",
  return: "Reintegro por cancelación",
  purchase: "Compra",
  discard: "Baja",
  start: "Consumo",
  finish: "Costo del pedido",
};
const lotCount = (count: number) => (count === 1 ? "1 lote" : count + " lotes");
function describe(data: Workshop, l: Lot) {
  const offer = data.offers.find((o) => o.id === l.offer);
  const actual = l.purchasedOffer && data.offers.find((o) => o.id === l.purchasedOffer);
  const recipe = data.recipes.find((r) => r.id === l.recipe);
  return {
    icon: offer?.icon,
    name: offer?.name ?? recipe?.name,
    origin: actual
      ? actual.supplier + " · Sustituye a " + offer?.supplier
      : (offer?.supplier ?? "Receta v" + recipe?.revision),
    unit: offer?.unit ?? "porciones",
    amount: l.recipe ? l.remaining : l.remaining / 100,
  };
}
export function Inventory(
  props: Props & {
    prepare: () => void;
    expiryOnly?: boolean;
    restock?: boolean;
    initialOpening?: boolean; review?: boolean;
    resume: () => void;
    purchases: () => void;
    orders: () => void;
  },
) {
  const { data } = props;
  const [counting, count] = useState<Lot>();
  const [summary, recordOpening] = useState("");
  const [opening, showOpening] = useState(!!props.initialOpening);
  const { lots, events } = data.stock;
  const today = data.stock.today ?? todayEcuador();
  const end = horizon(today);
  const totals = useMemo(() => stockValue(lots.filter((l) => !expired(l, today))), [lots, today]);
  const [expiryOnly, filterExpiry] = useState(!!props.expiryOnly);
  const [week, showWeek] = useState(false);
  const tomorrow = new Date(Date.parse(today + "T00:00Z") + 86400000).toISOString().slice(0, 10);
  const groups = useMemo(
    () => stockGroups(expiryOnly ? expiryWindow(lots, week ? end : tomorrow) : lots, today, data.stock.versions),
    [lots, today, expiryOnly, tomorrow, week, end, data.stock.versions],
  );
  const rows = useMemo(() => replenishment(data, today), [data, today]);
  const alerts = rows.filter((r) => r.packs || r.low || r.beforeDelivery).length;
  const stale = lots.filter((l) => expired(l, today));
  const soon = lots.filter((l) => l.expiry && l.expiry >= today && l.expiry <= end).length;
  const theme = data.identity?.theme;
  const openingAction = (
    <PurchaseRow
      icon="layers-outline"
      title={summary ? "Contar otro ingrediente" : "Ya lo tenía al empezar"}
      hint="Suma lo que te quedaba sin registrar un pago ni una deuda."
      onPress={() => {
        recordOpening("");
        showOpening(true);
      }}
    />
  );
  const [mode, setMode] = useState<"lots" | "events" | "restock">(props.restock ? "restock" : "lots");
  const [edit, setEdit] = useState<Lot | "buy" | null>(null);
  return (
    <>
      {expiryOnly && mode === "lots" && (
        <Card>
          <Text style={s.title}>Revisar caducidades</Text>
          <Text style={s.text}>
            {groups.length
              ? week
                ? "Lotes vencidos o que vencen en los próximos siete días."
                : "Solo se muestran los lotes vencidos o que vencen hoy o mañana."
              : "Ya no hay lotes por revisar."}
          </Text>
          <GhostButton label="Ver todo el inventario" onPress={() => filterExpiry(false)} />
        </Card>
      )}
      {!expiryOnly && mode === "lots" && (
        <>
          {summary && (
            <>
              <Text accessibilityLiveRegion="polite" style={s.label}>
                Inventario inicial guardado
              </Text>
              <Text style={s.text}>{summary}</Text>
              <Text style={s.small}>Tu caja y tus deudas siguen igual.</Text>
              {!data.orders.length && (
                <PrimaryButton label="Continuar con mi primera venta" onPress={props.resume} />
              )}
              <View style={s.divider} />
            </>
          )}

          {(data.stock.pausedAt || props.review) && <Details label={data.stock.pausedAt ? "Revisar cantidades · Pausa del " + data.stock.pausedAt : "Revisar cantidades"} initiallyOpen={props.review}>
            <Text style={s.small}>Compara lo que tienes hoy con los saldos anteriores. En cada lote puedes registrar la cantidad real sin duplicar compras ni gastos.</Text>
          </Details>}
          {lots.length > 0 ? (
            <PanelSummary
              theme={theme}
              label="Inventario disponible"
              total={totals.total}
              parts={[
                { label: "Ingredientes", value: totals.supplies },
                { label: "Preparaciones", value: totals.prepared },
              ]}
              action={
                stale.length || soon
                  ? {
                      label: stale.length
                        ? lotCount(stale.length) +
                          " sin usar por caducidad · " +
                          money(stockValue(stale).total)
                        : lotCount(soon) + (soon === 1 ? " vence" : " vencen") + " en 7 días o menos",
                      press: () => {
                        showWeek(true);
                        filterExpiry(true);
                      },
                    }
                  : undefined
              }
            />
          ) : (
            <Card>
              <Text style={s.title}>¿Qué tienes a mano?</Text>
              {openingAction}
              <View style={s.divider} />
              <PurchaseRow
                icon="cart-outline"
                title="Registrar compra"
                hint="Suma lo que recibiste y anota cuánto pagaste o debes."
                onPress={() => setEdit("buy")}
              />
            </Card>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.small }}>
            {!!data.recipes.length && (
              <QuickAction
                theme={theme}
                icon="restaurant-outline"
                label="Preparar para vender"
                hint="Convierte ingredientes en porciones sin tomar un pedido."
                press={props.prepare}
              />
            )}
            {!!lots.length && (
              <QuickAction
                theme={theme}
                icon="cart-outline"
                label="Registrar compra"
                hint="Registra lo recibido y cuánto pagaste o debes."
                press={() => setEdit("buy")}
              />
            )}
          </View>
          {!!alerts && (
            <GhostButton label={"Revisar reposición · " + alerts} onPress={() => setMode("restock")} />
          )}
          <Details label="Más opciones de inventario">
            {!!lots.length && openingAction}
            <GhostButton label="Ver qué falta comprar" onPress={props.purchases} />
            {!lots.length && !events.length && !rows.length && !!data.offers.length && (
              <GhostButton label="Definir una reserva mínima" onPress={() => setMode("restock")} />
            )}
            <Text style={s.small}>
              Se descuentan ingredientes al iniciar un pedido o guardar una tanda. Cotizar y simular no cambia
              el inventario.
            </Text>
          </Details>
        </>
      )}
      {!expiryOnly && (lots.length > 0 || events.length > 0 || rows.length > 0 || mode !== "lots") && (
        <Segmented
          adaptive
          value={mode}
          options={[
            { value: "lots", label: "Lotes" },
            { value: "restock", label: "Reponer" },
            { value: "events", label: "Historial" },
          ]}
          onChange={setMode}
        />
      )}
      {mode === "restock" ? (
        <ReplenishmentPanel {...props} today={today} rows={rows} />
      ) : mode === "lots" ? (
        <>
          <Browse
            key={expiryOnly ? "expiry" : "all"}
            items={groups}
            hint="Buscar existencia o proveedor"
            label={(g) =>
              g.lots
                .map((l) => {
                  const i = describe(data, l);
                  return i.name + " " + i.origin;
                })
                .join(" ")
            }
          >
            {(g) => {
              const first = g.lots[0];
              const item = describe(data, first);
              const current = first.offer && stockId(data.stock, first.offer);
              const offer = data.offers.find((o) => o.id === current);
              return (
                <Card key={g.id}>
                  <View style={s.row}>
                    <ItemIcon
                      icon={item.icon}
                      name={item.name ?? ""}
                      kind={offer ? "supply" : "product"}
                      size={50}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={s.title}>{item.name}</Text>
                      <Text style={s.small}>
                        {offer
                          ? offer.supplier +
                            " · " +
                            stockAmount(offer.size, offer.unit) +
                            " · Referencia " +
                            money(offer.cents)
                          : item.origin}
                      </Text>
                    </View>
                  </View>
                  <Amount
                    label={
                      (expiryOnly ? "Disponible en estos lotes · " : "Disponible · ") +
                      stockAmount(g.quantity, item.unit)
                    }
                    value={g.value}
                  />
                  {offer && g.lots.some((lot) => lot.offer !== offer.id) && (
                    <Text style={s.small}>
                      Incluye compras a precios anteriores. Cada lote conserva su costo.
                    </Text>
                  )}
                  {!!g.expired && (
                    <Text style={[s.label, { color: brand.danger }]}>
                      Fuera del disponible por caducidad · {lotCount(g.expired)}
                    </Text>
                  )}
                  <Details
                    label={"Ver " + lotCount(g.lots.length) + " y registrar bajas"}
                    initiallyOpen={props.review || expiryOnly || !!g.expired}
                  >
                    {g.lots.map((l) => {
                      const detail = describe(data, l);
                      return (
                        <View key={l.id} style={{ gap: 5 }}>
                          <View style={s.divider} />
                          <Text style={s.small}>
                            {detail.origin} · {l.created}
                          </Text>
                          <Amount label={stockAmount(detail.amount, detail.unit)} value={l.value} />
                          {!!l.expiry && (
                            <Text style={[s.label, expired(l, today) && { color: brand.danger }]}>
                              {expired(l, today) ? "Vencido" : l.expiry === today ? "Vence hoy" : "Vence"} ·{" "}
                              {l.expiry.split("-").reverse().join("/")}
                            </Text>
                          )}
                          {data.activity==="preparations" && !expired(l,today) && <ItemAction icon="calculator-outline" label="Recontar" item={detail.name??detail.origin} onPress={()=>count(l)} />}
                          <ItemAction
                            icon="remove-circle-outline"
                            label="Dar de baja"
                            item={[detail.name, detail.origin, l.created].join(" · ")}
                            onPress={() => setEdit(l)}
                          />
                        </View>
                      );
                    })}
                  </Details>
                </Card>
              );
            }}
          </Browse>
        </>
      ) : (
        <>
          <Amount label="Bajas de los últimos 28 días" value={data.stock.losses ?? 0} strong />
          <Text style={s.small}>Últimos 50 movimientos. El costo del pedido ya incluye los consumos.</Text>
          <Browse items={events} hint="Buscar movimiento" label={(e) => e.detail.name + " " + labels[e.kind]}>
            {({ version, created, kind, detail: v }) => (
              <Card key={version}>
                <Eyebrow>
                  {v.invoice
                    ? "Factura " + v.invoice + " · " + v.purchased
                    : (v.batches
                        ? "Producción para inventario"
                        : v.counter
                          ? "Costo de venta"
                          : labels[kind]) +
                      " · " +
                      (v.purchased ? v.purchased.split("-").reverse().join("/") : created)}
                </Eyebrow>
                <Text style={s.label}>
                  {v.name} · {money(v.cents)}
                </Text>
                {!!v.batches && (
                  <Text style={s.small}>
                    {v.batches === 1 ? "1 tanda" : v.batches + " tandas"} · {v.portions} porciones
                  </Text>
                )}
                {v.counter && (
                  <Text style={s.small}>
                    {v.units
                      ? "Salida de inventario · " + v.units + (v.units === 1 ? " unidad" : " unidades")
                      : v.portions
                        ? "Salida de inventario · " +
                          v.portions +
                          " " +
                          (v.portions === 1 ? "porción" : "porciones")
                        : "Venta sin salida de inventario"}
                  </Text>
                )}
                {kind==="count" && <Text style={s.small}>Antes · {Number(v.before)/(v.prepared?1:100)} {v.unit} · Ahora · {Number(v.after)/(v.prepared?1:100)} {v.unit}</Text>}
                {kind === "purchase" && (
                  <Text style={s.small}>
                    Al recibir · Pagaste {money(v.paid ?? v.cents)}
                    {v.paid !== undefined && v.paid < v.cents
                      ? " · Quedaron a crédito " + money(v.cents - v.paid)
                      : ""}
                  </Text>
                )}
                {!!v.amount && (
                  <Text style={s.text}>
                    {v.prepared ? v.amount + " " + v.unit : stockAmount(v.amount / 100, v.unit ?? "")} ·{" "}
                    {v.reason ?? v.supplier}
                  </Text>
                )}
              </Card>
            )}
          </Browse>
        </>
      )}
      {counting && <Recount {...props} lot={counting} close={()=>count(undefined)} />}
      {opening && (
        <OpeningSheet
          {...props}
          saved={(text) => {
            recordOpening(text);
            showOpening(false);
          }}
          close={() => showOpening(false)}
        />
      )}
      {edit && <StockSheet {...props} lot={edit === "buy" ? null : edit} close={() => setEdit(null)} />}
    </>
  );
}
export function StockSheet({
  lot,
  data,
  session,
  close,
  refresh,
  plan,
  onReceived,
  manual = false,
}: Props & {
  manual?: boolean;
  lot: Lot | null;
  close: () => void;
  onReceived?: (receipt:PurchaseReceipt) => void;
  plan?: { id: string; packs: number; cents: number; replace?: string };
}) {
  useMovementDraft(true);
  const inventory = data.stock.inventoryMode !== "off";
  const current = useMemo(
    () => (plan || lot ? new Set<string>() : currentIds(data.offers)),
    [data.offers, plan, lot],
  );
  const [id, pick] = useState(plan?.id ?? "");
  const [adding, add] = useState(false);
  const [invoice, importInvoice] = useState(false);
  const [extra, append] = useState<Offer[]>([]);
  const [receiving, receive] = useState<SupplyOrder>();
  const offers = useMemo(
    () => [...extra, ...data.offers.filter((o) => current.has(o.id) && !extra.some((e) => e.id === o.id))],
    [data.offers, current, extra],
  );
  const previous = useMemo(() => lastPurchases(data.stock, offers), [data.stock, offers]);
  const recent = previous.get(id);
  const choices = useMemo(() => offers
    .map((o) => ({
      key: o.id,
      label: o.name + " · " + o.supplier + " · " + stockAmount(o.size, o.unit) + " · " + money(o.cents),
    }))
    .sort((a, b) => (previous.get(b.key)?.day ?? "").localeCompare(previous.get(a.key)?.day ?? "")),
    [offers, previous],
  );
  const offer = extra.find((o) => o.id === id) ?? data.offers.find((o) => o.id === id);
  const waiting = data.stock.supplies?.find((o) => stockId(data.stock, o.offer) === stockId(data.stock, id) && pending(o) > 0);
  function exit() {
    close();
    if (extra.length) refresh();
  }
  function leavePurchase(action: () => void) {
    if (lot || (purchased === today && !expiry && !price && quantity === String(plan?.packs ?? 1) && payment.mode === "full"))
      return action();
    setDialog({
      title: "¿Descartar los datos de la compra?",
      message: "Se perderán los cambios de esta entrada. Los precios ya guardados se conservan.",
      actions: [
        { label: "Seguir editando", tone: "cancel" },
        { label: "Descartar cambios", tone: "danger", onPress: action },
      ],
    });
  }
  function select(v: string) {
    if (v === id) return;
    pick(v);
    setQuantity("1");
    setRepeated(false);
    setPayment(initialPayment);
    setExpiry("");
    setPrice("");
    setError("");
  }
  const target = plan?.replace ? data.offers.find((o) => o.id === plan.replace) : undefined;
  const item = lot ? describe(data, lot) : null;
  const [quantity, setQuantity] = useState(String(item?.amount ?? plan?.packs ?? 1));
  const [payment, setPayment] = useState(initialPayment);
  const [price, setPrice] = useState("");
  const [repeated, setRepeated] = useState(false);
  const today = data.stock.today ?? todayEcuador();
  const [purchased, setPurchased] = useState(today);
  const [expiry, setExpiry] = useState("");
  const [reason, setReason] = useState(lot && expired(lot, today) ? "Caducidad" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const unitCents = plan?.cents ?? offer?.cents ?? 0;
  const suggested = /^\d{1,6}$/.test(quantity) ? ((unitCents * Number(quantity)) / 100).toFixed(2) : "";
  function totals() {
    if (!offer || lot) return;
    try {
      return purchaseTotals(quantity, price, offer.size, unitCents);
    } catch {
      return undefined;
    }
  }
  const preview = totals();
  const balance =
    preview && offer ? purchaseBalance(data.stock.lots, today, target?.id ?? offer.id, preview.amount, data.stock.versions) : null;
  const sending = useRef(false);
  const reviewPurchase = !!target || !!waiting;
  async function send(body: object) {
    if (sending.current) return;
    sending.current = true;
    setError("");
    setBusy(true);
    try {
      const receipt=await api<PurchaseReceipt>("business/" + (lot ? "discard" : "purchase"), session, {
        ...body,
        version: data.stock.version,
      });
      if (!lot) onReceived?.(receipt);
      close();
      refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      sending.current = false;
    }
  }
  function review() {
    try {
      let body: object, message: string;
      let details: SomaDialogSpec["details"];
      if (lot && item) {
        const amount = lot.recipe
          ? numberField(quantity, "Porciones", false, 1, lot.remaining)
          : rawAmount(quantity, item.unit, "Cantidad");
        if (amount > lot.remaining || !reason.trim())
          throw Error("Revisa la cantidad disponible y escribe el motivo.");
        body = { lot: lot.id, amount, reason: reason.trim() };
        message =
          item.name +
          " · " +
          quantity +
          " " +
          item.unit +
          "\n" +
          reason.trim() +
          "\nSe descontará de este lote.";
      } else if (offer) {
        const { packs, cents, amount } = purchaseTotals(quantity, price, offer.size, unitCents);
        const split = splitPurchase(cents, payment);
        if (split.due && split.due < purchased) throw Error("El vencimiento no puede ser anterior a la compra.");
        body = {
          ...(split.remaining ? { paid: split.paid, due: split.due } : {}),
          offer: id,
          purchased,
          packs,
          cents,
          expiry: expiry || undefined,
          ...(target ? { replace: target.id, equivalent: true } : {}),
        };
        if (!reviewPurchase) return void send(body);
        const stock = purchaseBalance(data.stock.lots, today, target?.id ?? id, amount, data.stock.versions);
        message =
          offer.name +
          " · " +
          offer.supplier +
          "\n" +
          packs +
          " × " +
          offer.size +
          " " +
          offer.unit +
          (target
            ? "\nConfirmo que es equivalente. Todo el lote se usará para las recetas de " +
              target.supplier +
              " · " +
              target.size +
              " " +
              target.unit +
              "."
            : "") +
          (waiting ? "\nEs una compra aparte. La orden #" + waiting.number + " seguirá pendiente." : "");
        details = [
          ...(inventory ? [{ label: "Disponible ahora", value: stockAmount(stock.before, offer.unit) },
          { label: "Entran", value: "+" + stockAmount(amount, offer.unit) },
          { label: "Quedarán", value: stockAmount(stock.after, offer.unit), highlight: true }] : [{label: "Cantidad", value: stockAmount(amount, offer.unit)}]),
          ...(expiry ? [{ label: "Vence", value: expiry.split("-").reverse().join("/") }] : []),
          { label: "Total", value: money(cents) },
          { label: purchased === today ? "Sale de caja hoy" : "Salida del " + purchased.split("-").reverse().join("/"), value: money(split.paid) },
          {
            label: split.remaining
              ? "Por pagar hasta " + payment.due.split("-").reverse().join("/")
              : "Deuda",
            value: money(split.remaining),
          },
        ];
      } else return;
      setDialog({
        title: lot ? "Confirmar baja" : target ? "Confirmar sustitución" : "Confirmar compra",
        message,
        details,
        note: lot
          ? undefined
          : "SOMA registra el movimiento de caja y la deuda que corresponda. No vuelvas a anotar este gasto.",
        actions: [
          { label: "Volver", tone: "cancel" },
          {
            label: lot ? "Dar de baja" : target ? "Aceptar y sustituir" : "Registrar compra",
            tone: lot ? "danger" : "primary",
            onPress: () => void send(body),
          },
        ],
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (invoice)
    return (
      <InvoiceSheet
        data={data}
        session={session}
        close={() => importInvoice(false)}
        saved={(receipt) => {
          onReceived?.(receipt);
          close();
          refresh();
        }}
      />
    );
  if (adding)
    return (
      <Editor
        edit={{ kind: "offer" }}
        forPurchase
        data={data}
        session={session}
        close={() => add(false)}
        saved={() => add(false)}
        newSupply={(o) => {
          append((list) => [o, ...list]);
          select(o.id);
          add(false);
        }}
      />
    );
  if (receiving)
    return <SupplyForm order={receiving} data={data} session={session} close={exit} refresh={refresh} />;
  const singleUnit = offer?.unit === "u" && offer.size === 1;
  const packLabel = singleUnit
    ? recent?.packs === 1 ? "unidad" : "unidades"
    : recent?.packs === 1 ? "paquete" : "paquetes";
  const label = item ? "Cantidad · " + item.unit : singleUnit ? "Unidades recibidas" : "Número de paquetes";
  return (
    <>
      <Sheet
        visible
        busy={busy}
        title={lot ? "Dar de baja" : "Registrar compra"}
        subtitle={item?.name ?? data.shop.name}
        onClose={() => leavePurchase(exit)}
      >
        {item ? (
          <Text style={s.text}>
            Cantidad del lote · {item.amount} {item.unit} · {item.origin}
          </Text>
        ) : plan && offer ? (
          <View style={{ gap: 4 }}>
            <Text style={s.label}>
              {offer.name} · {offer.supplier}
            </Text>
            <Text style={s.text}>
              {singleUnit
                ? "Precio de referencia por unidad"
                : offer.size + " " + offer.unit + " por paquete"}{" "}
              · {money(plan.cents)}
            </Text>
            {target && (
              <Text style={s.text}>
                Sustituye a {target.supplier} · {target.size} {target.unit}. Comprueba composición, calidad y
                alérgenos antes de continuar.
              </Text>
            )}
          </View>
        ) : (
          <>
            {!manual && !id && (
              <>
                <PurchaseRow
                  icon="receipt-outline"
                  title="Importar factura"
                  hint="Registra varios artículos juntos con una foto, PDF o XML."
                  onPress={() => importInvoice(true)}
                />
                <View style={s.divider} />
              </>
            )}
            {offers.length > 0 ? (
              <>
                <Field label="¿Qué recibiste?">
                  <Choice
                    initiallyOpen={!id}
                    hint="Buscar artículo o proveedor"
                    items={choices}
                    selected={id}
                    onPick={(v) => {
                      if (v !== id) leavePurchase(() => select(v));
                    }}
                  />
                </Field>
                {!id && <GhostButton label="Añadir un artículo nuevo" onPress={() => add(true)} />}
              </>
            ) : (
              <PrimaryButton label="Registrar mi primer artículo" onPress={() => add(true)} />
            )}
            {extra.some((o) => o.id === id) && (
              <Text style={s.small}>
                Precio guardado. Falta registrar la compra.
              </Text>
            )}
          </>
        )}
        {waiting && !lot && (
          <>
            <Text style={s.label}>
              La orden #{waiting.number} tiene {pending(waiting)} paquetes pendientes. Si es esa entrega,
              recíbela desde la orden.
            </Text>
            <GhostButton
              label={"Recibir orden #" + waiting.number}
              onPress={() => leavePurchase(() => receive(waiting))}
            />
            <Eyebrow>Solo si es otra compra</Eyebrow>
          </>
        )}
        {(lot || offer) && (
          <>
            {!plan && !lot && recent && !waiting && !repeated && !price && quantity === "1" &&
              (recent.packs !== 1 || recent.cents !== unitCents) && (
              <PurchaseRow
                icon="refresh-outline"
                title={"Usar cantidad y total del " + recent.day.split("-").reverse().join("/")}
                hint={recent.packs + " " + packLabel + " · " + money(recent.cents) + " en total"}
                onPress={() => {
                  const fields = purchaseFields(recent);
                  setQuantity(fields.quantity);
                  setPrice(fields.price);
                  setRepeated(true);
                  setError("");
                }}
              />
            )}
            {repeated && <Text style={s.text}>Copiaste la cantidad y el total. Revisa el precio y el pago de esta compra.</Text>}
            <Field label={label}>
              <BusinessInput
                accessibilityLabel={label}
                keyboardType={lot ? "decimal-pad" : "number-pad"}
                selectTextOnFocus
                value={quantity}
                onChangeText={(next) => {
                  if (repeated && next !== quantity) {
                    setRepeated(false);
                    setPrice("");
                  }
                  setQuantity(next);
                }}
              />
            </Field>
            {lot ? (
              <Field label="Motivo">
                <BusinessInput
                  accessibilityLabel="Motivo"
                  value={reason}
                  maxLength={160}
                  onChangeText={setReason}
                />
              </Field>
            ) : (
              <>
                <Field
                  label="Total de la compra de este artículo (USD)"
                  hint={
                    price.trim()
                      ? "Comprueba el total si cambiaste la cantidad."
                      : "Si cambió el precio, escribe el total por toda la cantidad recibida."
                  }
                >
                  <BusinessInput
                    accessibilityLabel="Total de la compra de este artículo"
                    currency
                    selectTextOnFocus
                    keyboardType="decimal-pad"
                    value={price}
                    placeholder={suggested}
                    onChangeText={(next) => { setRepeated(false); setPrice(next); }}
                  />
                </Field>
                {inventory && balance && preview && offer && (
                  <View style={{ gap: 4 }}>
                    <Text style={s.label} accessibilityLiveRegion="polite">
                      Quedarán {stockAmount(balance.after, offer.unit)} en inventario
                    </Text>
                    <Text style={s.small}>
                      {stockAmount(balance.before, offer.unit)} disponibles +{" "}
                      {stockAmount(preview.amount, offer.unit)} recibidos · {money(preview.cents)} en total
                    </Text>
                  </View>
                )}
                {inventory && <Details
                  label={
                    expiry ? "Vence el " + expiry.split("-").reverse().join("/") : "Añadir fecha de caducidad"
                  }
                >
                  <Field label="Caducidad del lote · opcional">
                    <DateField today={today} optional min={today} value={expiry} onChange={setExpiry} />
                  </Field>
                </Details>}
                <Field label="Fecha de compra" hint="El pago inicial se registra en Caja ese día.">
                  <DateField today={today} value={purchased} max={today} onChange={setPurchased} />
                </Field>
                <PurchasePaymentFields
                  purchased={purchased}
                  payment={payment}
                  change={setPayment}
                  today={today}
                  total={preview?.cents}
                />
                <Text style={s.small}>SOMA registra el pago y cualquier deuda. Tus recetas conservan su precio de referencia.</Text>
              </>
            )}
            <FormError text={error} />
            <PrimaryButton label={lot ? "Revisar baja" : reviewPurchase ? "Revisar compra" : "Registrar compra" + (preview ? " · " + money(preview.cents) : "")} busy={busy} onPress={review} />
          </>
        )}
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}

function Recount({data,session,refresh,lot,close}:Props & {lot:Lot;close:()=>void}){
  const item=describe(data,lot);
  const [input,change]=useState("");
  const [error,fail]=useState("");
  const [busy,wait]=useState(false);
  async function save(){
    if(busy)return;
    wait(true);
    try{
      const actual=lot.recipe?numberField(input,"Porciones",false,0):/^0([.,]0{1,2})?$/.test(input.trim())?0:rawAmount(input,item.unit,"Cantidad");
      if(actual===lot.remaining) return close();
      await api("business/recount",session,{version:data.stock.version,lot:lot.id,amount:actual});
      close();
      refresh();
    }catch(e){fail(e instanceof Error?e.message:"No se guardó el recuento.");wait(false);}
  }
  return <Sheet visible title="Recuento físico" subtitle={item.name+" · "+item.origin} busy={busy} onClose={close}>
    <Text style={s.text}>En este lote figuran {item.amount} {item.unit}. Escribe el total que tienes, no la diferencia.</Text>
    <Field label={"Cantidad real en "+item.unit}>
      <BusinessInput value={input} onChangeText={change} keyboardType={lot.recipe||item.unit==="u"?"number-pad":"decimal-pad"} accessibilityLabel="Cantidad real"/>
    </Field>
    <Text style={s.small}>Ajusta únicamente este lote y conserva su costo proporcional. No mueve dinero ni anota pérdidas. Si desperdiciaste producto, usa Dar de baja.</Text>
    <FormError text={error}/>
    <PrimaryButton label="Guardar recuento" busy={busy} onPress={save}/>
  </Sheet>;
}
