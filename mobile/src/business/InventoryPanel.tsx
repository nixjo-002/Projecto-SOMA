import { initialPayment, PurchasePaymentFields } from "./PurchasePaymentFields";
import { splitPurchase } from "./supplyOrders";
import { ReplenishmentPanel } from "./ReplenishmentPanel";
import { expired, horizon, replenishment } from "./replenishment";
import { todayEcuador } from "../member/finance/input";
import { Amount } from "./MoneyRows";
import { ItemAction } from "./ItemAction";
import { brand } from "../brand";
import { BusinessInput } from "./BusinessInput";
import { currentIds } from "./offerHistory";
import { ItemIcon } from "./ItemIcon";
import { Choice, Browse } from "./Browse";
import { useMemo, useState } from "react";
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
import { money, numberField, offerLabel, type Workshop } from "./model";
import { stockValue, purchaseTotals, rawAmount, type Lot } from "./inventory";

type Props = { data: Workshop; session: Session; refresh: () => void };
const labels = { purchase: "Compra", discard: "Baja", start: "Consumo", finish: "Costo del pedido" };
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
export function Inventory(props: Props & { addOffer: () => void; orders: () => void }) {
  const { data } = props;
  const { lots, events } = data.stock;
  const today = data.stock.today ?? todayEcuador();
  const end = horizon(today);
  const totals = useMemo(() => stockValue(lots.filter((l) => !expired(l, today))), [lots, today]);
  const rows = useMemo(() => replenishment(data, today), [data, today]);
  const alerts = rows.filter((r) => r.packs || r.low || r.beforeDelivery).length;
  const stale = lots.filter((l) => expired(l, today));
  const soon = lots.filter((l) => l.expiry && l.expiry >= today && l.expiry <= end).length;
  const [mode, setMode] = useState<"lots" | "events" | "restock">("lots");
  const [edit, setEdit] = useState<Lot | "buy" | null>(null);
  return (
    <>
      {mode === "lots" && (
        <Card>
          <Eyebrow>Inventario disponible</Eyebrow>
          <Text style={[s.title, { fontSize: 30 }]}>{money(totals.total)}</Text>
          {totals.total > 0 && (
            <View style={{ flexDirection: "row", height: 9, borderRadius: 5, overflow: "hidden" }}>
              <View style={{ flex: totals.supplies, backgroundColor: brand.forest }} />
              <View style={{ flex: totals.prepared, backgroundColor: brand.gold }} />
            </View>
          )}
          <Amount
            label={"Insumos · " + lotCount(totals.count)}
            value={totals.supplies}
            color={brand.forest}
          />
          <Amount
            label={"Preparaciones · " + lotCount(lots.length - stale.length - totals.count)}
            value={totals.prepared}
            color={brand.gold}
          />
          {!!stale.length && (
            <Text style={[s.label, { color: brand.danger }]}>
              Por dar de baja · {lotCount(stale.length)} · {money(stockValue(stale).total)}
            </Text>
          )}
          {!!soon && <Text style={s.label}>Caducidad en 7 días o menos · {soon}</Text>}
          {!!alerts && (
            <GhostButton label={"Revisar reposición · " + alerts} onPress={() => setMode("restock")} />
          )}
          {data.offers.length ? (
            <PrimaryButton label="Registrar compra" onPress={() => setEdit("buy")} />
          ) : (
            <GhostButton label="Registrar el primer insumo" onPress={props.addOffer} />
          )}
        </Card>
      )}
      <Segmented
        value={mode}
        options={[
          { value: "lots", label: "Lotes" },
          { value: "restock", label: "Reponer" },
          { value: "events", label: "Historial" },
        ]}
        onChange={setMode}
      />
      {mode === "restock" ? (
        <ReplenishmentPanel {...props} today={today} rows={rows} />
      ) : mode === "lots" ? (
        <>
          {!lots.length && (
            <Text style={s.text}>
              Registrar el precio de un insumo no agrega existencias. Cuando lo compres, registra la cantidad
              que recibiste.
            </Text>
          )}
          <Browse
            items={lots}
            hint="Buscar existencia o proveedor"
            label={(l) => {
              const i = describe(data, l);
              return i.name + " " + i.origin;
            }}
          >
            {(l) => {
              const item = describe(data, l);
              return (
                <Card key={l.id}>
                  <View style={s.row}>
                    <ItemIcon
                      icon={item.icon}
                      name={item.name ?? ""}
                      kind={l.offer ? "supply" : "product"}
                      size={52}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={s.title}>{item.name}</Text>
                      <Text style={s.small}>
                        {item.origin} · {l.created}
                      </Text>
                    </View>
                  </View>
                  {!!l.expiry && (
                    <Text style={[s.label, expired(l, today) && { color: brand.danger }]}>
                      {expired(l, today)
                        ? "Vencido · No disponible"
                        : l.expiry === today
                          ? "Vence hoy"
                          : "Vence"}{" "}
                      · {l.expiry.split("-").reverse().join("/")}
                    </Text>
                  )}
                  <Amount label={item.amount + " " + item.unit} value={l.value} />
                  <View style={s.divider} />
                  <View style={{ alignItems: "flex-end" }}>
                    <ItemAction
                      icon="remove-circle-outline"
                      label="Dar de baja"
                      item={[item.name, item.origin, l.created].join(" · ")}
                      onPress={() => setEdit(l)}
                    />
                  </View>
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
                  {labels[kind]} · {created}
                </Eyebrow>
                <Text style={s.label}>
                  {v.name} · {money(v.cents)}
                </Text>
                {!!v.amount && (
                  <Text style={s.text}>
                    {v.prepared ? v.amount : v.amount / 100} {v.unit} · {v.reason ?? v.supplier}
                  </Text>
                )}
              </Card>
            )}
          </Browse>
        </>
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
}: Props & {
  lot: Lot | null;
  close: () => void;
  plan?: { id: string; packs: number; cents: number; replace?: string };
}) {
  useMovementDraft(true);
  const current = useMemo(
    () => (plan || lot ? new Set<string>() : currentIds(data.offers)),
    [data.offers, plan, lot],
  );
  const [id, pick] = useState(plan?.id ?? data.offers.find((o) => current.has(o.id))?.id ?? "");
  const offer = data.offers.find((o) => o.id === id);
  const target = plan?.replace ? data.offers.find((o) => o.id === plan.replace) : undefined;
  const item = lot ? describe(data, lot) : null;
  const [quantity, setQuantity] = useState(String(item?.amount ?? plan?.packs ?? 1));
  const [payment, setPayment] = useState(initialPayment);
  const [price, setPrice] = useState("");
  const today = data.stock.today ?? todayEcuador();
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
  async function send(body: object) {
    setBusy(true);
    try {
      await api("business/" + (lot ? "discard" : "purchase"), session, {
        ...body,
        version: data.stock.version,
      });
      close();
      refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  function review() {
    try {
      let body: object, message: string;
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
        body = {
          ...(split.remaining ? { paid: split.paid, due: split.due } : {}),
          offer: id,
          packs,
          cents,
          expiry: expiry || undefined,
          ...(target ? { replace: target.id, equivalent: true } : {}),
        };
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
          "\nEntran " +
          amount +
          " " +
          offer.unit +
          " al inventario." +
          "\nTotal · " +
          money(cents) +
          "\nSalida de caja · " +
          money(split.paid) +
          (split.remaining
            ? "\nPor pagar · " +
              money(split.remaining) +
              " hasta el " +
              payment.due.split("-").reverse().join("/")
            : "") +
          "\nSOMA registra la compra una sola vez. No agregues otro gasto." +
          (expiry ? "\nCaducidad · " + expiry.split("-").reverse().join("/") : "") +
          (target
            ? "\nConfirmo que este insumo es equivalente. Todo el lote se usará para recetas de " +
              target.supplier +
              " · " +
              target.size +
              " " +
              target.unit +
              "."
            : "");
      } else return;
      setDialog({
        title: lot ? "Confirmar baja" : target ? "Confirmar sustitución" : "Confirmar compra",
        message,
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
  const label = item ? "Cantidad · " + item.unit : "Número de paquetes";
  return (
    <>
      <Sheet
        visible
        busy={busy}
        title={lot ? "Dar de baja" : "Registrar compra"}
        subtitle={item?.name ?? data.shop.name}
        onClose={close}
      >
        {item ? (
          <Text style={s.text}>
            Disponible · {item.amount} {item.unit} · {item.origin}
          </Text>
        ) : plan && offer ? (
          <View style={{ gap: 4 }}>
            <Text style={s.label}>
              {offer.name} · {offer.supplier}
            </Text>
            <Text style={s.text}>
              {offer.size} {offer.unit} por paquete · {money(plan.cents)}
            </Text>
            {target && (
              <Text style={s.text}>
                Sustituye a {target.supplier} · {target.size} {target.unit}. Comprueba composición, calidad y
                alérgenos antes de continuar.
              </Text>
            )}
          </View>
        ) : (
          <Field label="Insumo y presentación">
            <Choice
              hint="Buscar insumo o proveedor"
              items={data.offers
                .filter((o) => current.has(o.id))
                .map((o) => ({ key: o.id, label: o.name + " · " + offerLabel(o) }))}
              selected={id}
              onPick={(v) => {
                pick(v);
                setPayment(initialPayment);
                setExpiry("");
                setPrice("");
              }}
            />
          </Field>
        )}
        <Field label={label}>
          <BusinessInput
            accessibilityLabel={label}
            keyboardType={lot ? "decimal-pad" : "number-pad"}
            selectTextOnFocus
            value={quantity}
            onChangeText={setQuantity}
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
              label="Total de la compra (USD)"
              hint={
                price.trim()
                  ? "Comprueba el total si cambiaste la cantidad."
                  : "Se usa el precio registrado. Escribe el total del recibo si fue distinto."
              }
            >
              <BusinessInput
                accessibilityLabel="Total de la compra"
                currency
                selectTextOnFocus
                keyboardType="decimal-pad"
                value={price}
                placeholder={suggested}
                onChangeText={setPrice}
              />
            </Field>
            <Field label="Caducidad del lote · opcional">
              <DateField today={today} optional min={today} value={expiry} onChange={setExpiry} />
            </Field>
            <PurchasePaymentFields
              payment={payment}
              change={setPayment}
              today={today}
              total={preview?.cents}
            />
            {preview && offer && (
              <Text style={s.small}>
                Entran {preview.amount} {offer.unit} al inventario. El precio de tus recetas se conserva.
              </Text>
            )}
          </>
        )}
        <FormError text={error} />
        <PrimaryButton label={lot ? "Revisar baja" : "Revisar compra"} busy={busy} onPress={review} />
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
