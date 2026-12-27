import { useMemo, useRef, useState } from "react";
import { Text } from "react-native";
import { api, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { todayEcuador } from "../member/finance/input";
import {
  DateField,
  Field,
  FormError,
  GhostButton,
  PrimaryButton,
  Segmented,
  Sheet,
} from "../member/finance/kit";
import { s } from "../member/ui";
import { useMovementDraft } from "../updateAccess";
import { Choice } from "./Browse";
import { BusinessInput } from "./BusinessInput";
import { Details } from "./Details";
import { Editor } from "./Editor";
import { purchaseBalance } from "./inventory";
import { money, type Offer, type Workshop } from "./model";
import { currentIds } from "./offerHistory";
import { openingStock } from "./openingStock";
import { stockAmount } from "./purchaseReview";

type Props = {
  data: Workshop;
  session: Session;
  close: () => void;
  saved: (summary: string) => void;
  refresh: () => void;
};
export function OpeningSheet({ data, session, close, saved, refresh }: Props) {
  const today = data.stock.today ?? todayEcuador();
  const [extra, append] = useState<Offer[]>([]);
  const offers = useMemo(() => {
    const ids = currentIds(data.offers);
    return [...extra, ...data.offers.filter((o) => ids.has(o.id) && !extra.some((e) => e.id === o.id))];
  }, [extra, data.offers]);
  const [adding, add] = useState(false);
  useMovementDraft(!adding);
  const [offer, pick] = useState<Offer>();
  const [quantity, enter] = useState("");
  const [unit, measure] = useState("");
  const [value, adjust] = useState("");
  const [expiry, date] = useState("");
  const [error, fail] = useState("");
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const opened = offer && data.stock.openings?.includes(offer.id);
  function leave() {
    if (lock.current) return;
    close();
    if (extra.length) refresh();
  }
  function discard(action: () => void) {
    if (!quantity && !value && !expiry) return action();
    ask({
      title: "¿Descartar esta cantidad?",
      message: "Los precios guardados se conservan. El inventario seguirá igual.",
      actions: [
        { label: "Seguir editando", tone: "cancel" },
        { label: "Descartar", tone: "danger", onPress: action },
      ],
    });
  }
  function select(o?: Offer) {
    pick(o);
    enter("");
    adjust("");
    date("");
    measure(o?.unit ?? "");
    fail("");
  }
  function preview() {
    if (!offer || !quantity) return;
    try {
      return openingStock(offer, quantity, unit, value);
    } catch {
      return;
    }
  }
  const result = preview();
  const balance = offer && purchaseBalance(data.stock.lots, today, offer.id, (result?.amount ?? 0) / 100, data.stock.versions);
  async function save(body: object, summary: string) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      await api("business/opening", session, body);
      saved(summary);
      refresh();
    } catch (e) {
      fail((e as Error).message);
      lock.current = false;
      wait(false);
    }
  }
  function review() {
    if (!offer || opened) return;
    try {
      const { amount, cents } = openingStock(offer, quantity, unit, value);
      const body = {
        version: data.stock.version,
        offer: offer.id,
        amount,
        cents,
        expiry: expiry || undefined,
      };
      fail("");
      ask({
        title: "¿Sumar al inventario inicial?",
        message: offer.name + " · " + offer.supplier,
        details: [
          { label: "Cantidad que añades", value: stockAmount(amount / 100, offer.unit) },
          { label: "Valor de esa cantidad", value: money(cents) },
          ...(expiry ? [{ label: "Caducidad", value: expiry }] : []),
        ],
        note: "Se registra una vez por presentación. No se genera un pago ni una deuda.",
        actions: [
          { label: "Corregir", tone: "cancel" },
          {
            label: "Sumar al inventario",
            onPress: () =>
              void save(
                body,
                offer.name + " · +" + stockAmount(amount / 100, offer.unit) + " · " + money(cents),
              ),
          },
        ],
      });
    } catch (e) {
      fail((e as Error).message);
    }
  }
  if (adding)
    return (
      <Editor
        edit={{ kind: "offer" }}
        forOpening
        data={data}
        session={session}
        close={() => add(false)}
        saved={() => add(false)}
        newSupply={(o) => {
          append((list) => [o, ...list]);
          select(o);
          add(false);
        }}
      />
    );
  const largeUnit = offer?.unit === "g" ? "kg" : "L";
  return (
    <>
      <Sheet
        visible
        fullHeight
        pageKey={offer?.id ?? "choose"}
        busy={busy}
        title="Lo que ya tenía"
        onClose={() => discard(leave)}
      >
        {!offer ? (
          <>
            <Text style={s.text}>
              Cuenta solo lo que ya tenías al empezar. No incluyas compras que ya registraste. Tu caja y tus
              deudas seguirán igual.
            </Text>
            {offers.length ? (
              <>
                <Field label="¿Qué ingrediente tienes?">
                  <Choice
                    initiallyOpen
                    selected=""
                    hint="Buscar ingrediente o proveedor"
                    items={offers.map((o) => ({
                      key: o.id,
                      label:
                        o.name +
                        " · " +
                        o.supplier +
                        " · " +
                        stockAmount(o.size, o.unit) +
                        (data.stock.openings?.includes(o.id) ? " · Ya contado" : ""),
                    }))}
                    onPick={(id) => select(offers.find((o) => o.id === id))}
                  />
                </Field>
                <GhostButton label="Registrar otro ingrediente" onPress={() => add(true)} />
              </>
            ) : (
              <>
                <Text style={s.label}>
                  Primero anota el precio del paquete completo. Después indica cuánto te queda.
                </Text>
                <PrimaryButton label="Registrar mi primer ingrediente" onPress={() => add(true)} />
              </>
            )}
          </>
        ) : (
          <>
            <Text style={s.title}>{offer.name}</Text>
            <Text style={s.text}>
              {offer.supplier} · {money(offer.cents)} por {stockAmount(offer.size, offer.unit)}
            </Text>
            {opened ? (
              <Text style={s.label}>
                Ya registraste las existencias iniciales de esta presentación. Para nuevas entradas, usa
                Compras.
              </Text>
            ) : (
              <>
                {!!balance?.before && (
                  <Text style={s.label}>
                    Ya hay {stockAmount(balance.before, offer.unit)} en inventario. Añade solo lo que falta
                    contar.
                  </Text>
                )}
                {offer.unit !== "u" && (
                  <Segmented
                    value={unit}
                    options={[
                      { value: offer.unit, label: offer.unit === "g" ? "Gramos" : "Mililitros" },
                      { value: largeUnit, label: largeUnit === "kg" ? "Kilos" : "Litros" },
                    ]}
                    onChange={(u) => {
                      if (u !== unit) {
                        measure(u);
                        enter("");
                        adjust("");
                        fail("");
                      }
                    }}
                  />
                )}
                <Field label={"¿Cuánto te queda? (" + (unit === "u" ? "unidades" : unit) + ")"}>
                  <BusinessInput
                    accessibilityLabel="Cantidad disponible"
                    keyboardType={unit === "u" ? "number-pad" : "decimal-pad"}
                    value={quantity}
                    onChangeText={(v) => {
                      enter(v);
                      adjust("");
                      fail("");
                    }}
                  />
                </Field>
                {result && balance && (
                  <Text accessibilityLiveRegion="polite" style={s.label}>
                    Añades {stockAmount(result.amount / 100, offer.unit)} por {money(result.cents)}. Quedarán{" "}
                    {stockAmount(balance.after, offer.unit)} disponibles.
                  </Text>
                )}
                <Details label={value ? "Valor corregido · $" + value : "Ajustar el valor estimado"}>
                  <Field
                    label="Valor de lo que queda (USD)"
                    hint="Deja en blanco para calcularlo con el precio del paquete."
                  >
                    <BusinessInput
                      currency
                      accessibilityLabel="Valor de lo que queda"
                      keyboardType="decimal-pad"
                      value={value}
                      onChangeText={(v) => {
                        adjust(v);
                        fail("");
                      }}
                    />
                  </Field>
                </Details>
                <Details label={expiry ? "Caduca el " + expiry : "Añadir caducidad (opcional)"}>
                  <DateField today={today} min={today} optional value={expiry} onChange={date} />
                </Details>
                <FormError text={error} />
                <PrimaryButton label="Revisar inventario inicial" busy={busy} onPress={review} />
              </>
            )}
            <GhostButton
              label="Elegir otro ingrediente"
              disabled={busy}
              onPress={() => discard(() => select())}
            />
          </>
        )}
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </>
  );
}
