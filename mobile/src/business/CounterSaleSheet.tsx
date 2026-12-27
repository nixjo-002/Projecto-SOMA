import { useMemo, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { api, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { s, Eyebrow } from "../member/ui";
import { Field, FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import { BusinessInput } from "./BusinessInput";
import { Browse } from "./Browse";
import { Option } from "./OrderStart";
import { orderEntry, saleUnit } from "./guidance";
import { money, portions, type Workshop } from "./model";
import { counterTotal, counterChoices, counterInput, type Choice } from "./counterSale";

type Review = {
  sale: number;
  prepared: number;
  packaging: number;
  cost: number;
  profit: number;
  remaining: number;
  required: number;
  quote?: string;
};
type Props = {
  data: Workshop;
  session: Session;
  close: () => void;
  schedule: () => void;
  saved: (quote: string) => void;
};
export function CounterSaleSheet({ data, session, close, schedule, saved }: Props) {
  useMovementDraft(true);
  const today = data.stock.today ?? todayEcuador();
  const options = useMemo(
    () => counterChoices(data.products, data.stock.lots, today),
    [data.products, data.stock.lots, today],
  );
  const canSchedule = orderEntry(data).kind === "order";
  const [choice, pick] = useState<Choice>();
  const [outside, toggle] = useState(false);
  const [count, setCount] = useState("1");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [method, pay] = useState<"cash" | "transfer">("cash");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const pending = useRef(false);
  const product = choice?.product;
  const unit = product && saleUnit(product);
  const items = options.filter((o) => (outside ? !o.available : !!o.units));
  const partial = options.filter((o) => o.available && !o.units);
  const total = counterTotal(count, price);
  async function submit(expectedCost?: number) {
    if (!choice || pending.current) return;
    Keyboard.dismiss();
    pending.current = true;
    wait(true);
    fail("");
    try {
      const body = counterInput(choice, count, price, cost, method, data.stock.version);
      const response = await api<Review>("business/counter-sale", session, {
        ...body,
        confirm: expectedCost !== undefined,
        expectedCost,
      });
      if (expectedCost !== undefined) {
        if (!response.quote) throw new Error("Revisa el historial antes de repetir esta venta.");
        saved(response.quote);
        return;
      }
      const loss = response.profit < 0;
      show({
        title: loss ? "Vendes por debajo del costo" : "¿Ya entregaste y cobraste?",
        tone: loss ? "danger" : "forest",
        message:
          body.quantity +
          " × " +
          choice.product.name +
          " · " +
          (method === "cash" ? "Efectivo" : "Transferencia"),
        details: [
          { label: "Cobro total", value: money(response.sale), highlight: true },
          { label: "Producto sin empaque", value: money(response.prepared) },
          ...(response.packaging ? [{ label: "Empaque", value: money(response.packaging) }] : []),
          { label: loss ? "Pérdida" : "Ganancia", value: money(Math.abs(response.profit)), highlight: true },
        ],
        note:
          (choice.available
            ? (response.required === 1 ? "Se descuenta " : "Se descuentan ") +
              portions(response.required) +
              (response.remaining === 1 ? ". Queda " : ". Quedan ") +
              portions(response.remaining) +
              ". "
            : "El inventario queda igual. ") +
          "Confirma solo si recibiste el pago completo y entregaste el producto.",
        actions: [
          { label: "Corregir", tone: "cancel" },
          {
            label: "Registrar venta",
            tone: loss ? "danger" : "primary",
            onPress: () => void submit(response.cost),
          },
        ],
      });
    } catch (e) {
      fail(e instanceof Error ? e.message : "Revisa el historial antes de repetir la venta.");
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  return (
    <Sheet
      visible
      busy={busy}
      fullHeight
      title="Vender ahora"
      pageKey={product?.id ?? String(outside)}
      onClose={() => {
        if (!busy) close();
      }}
    >
      {choice && product && unit ? (
        <>
          <View style={{ gap: 4 }}>
            <Eyebrow>{choice.available ? "Del inventario" : "Preparado fuera de SOMA"}</Eyebrow>
            <Text style={s.title}>{product.name}</Text>
            <Text style={s.text}>
              {portions(product.portions)} por {unit.one}
              {choice.available ? " · Puedes vender hasta " + choice.units : ""}
            </Text>
          </View>
          <Field label={"¿Cuántas " + (unit.many === "productos" ? "unidades" : unit.many) + " entregas?"}>
            <BusinessInput
              accessibilityLabel="Cantidad"
              keyboardType="number-pad"
              selectTextOnFocus
              value={count}
              onChangeText={(v) => {
                setCount(v);
                fail("");
              }}
            />
          </Field>
          <Field label={"Precio por " + unit.one + " (USD)"}>
            <BusinessInput
              currency
              accessibilityLabel="Precio"
              keyboardType="decimal-pad"
              selectTextOnFocus
              value={price}
              onChangeText={(v) => {
                setPrice(v);
                fail("");
              }}
            />
          </Field>
          {!choice.available && (
            <>
              <Field label={"Costo por " + unit.one + " sin empaque (USD)"}>
                <BusinessInput
                  currency
                  accessibilityLabel="Costo sin empaque"
                  keyboardType="decimal-pad"
                  value={cost}
                  onChangeText={(v) => {
                    setCost(v);
                    fail("");
                  }}
                />
              </Field>
              <Text style={s.small}>
                Incluye ingredientes y trabajo. Esta venta no descuenta existencias.
              </Text>
            </>
          )}
          {!!product.packaging && (
            <Text style={s.small}>
              SOMA suma {money(product.packaging)} de empaque al costo de cada {unit.one}.
            </Text>
          )}
          <Text style={s.label}>¿Cómo te pagaron?</Text>
          <Segmented
            adaptive
            value={method}
            onChange={pay}
            options={[
              { label: "Efectivo", value: "cash" },
              { label: "Transferencia", value: "transfer" },
            ]}
          />
          {!!error && <FormError text={error} />}
          <PrimaryButton
            busy={busy}
            label={total === null ? "Revisar venta" : "Revisar venta · " + money(total)}
            onPress={() => void submit()}
          />
          <GhostButton
            disabled={busy}
            label="Cambiar producto"
            onPress={() => {
              pick(undefined);
              fail("");
            }}
          />
        </>
      ) : (
        <>
          <Text style={s.title}>
            {outside
              ? "Preparado fuera de SOMA"
              : items.length
                ? "¿Qué entregas ahora?"
                : "Sin productos listos en inventario"}
          </Text>
          <Text style={s.text}>
            {outside
              ? "Elige solo productos ya preparados que no registraste en SOMA. Necesitarás su costo."
              : items.length
                ? "Para entregas con pago completo. Se usa primero lo que vence antes."
                : canSchedule
                  ? "Si todavía tienes que prepararlo o te pagan después, elige Tomar pedido."
                  : "Si ya lo preparaste, puedes registrar la venta con su costo."}
          </Text>
          {!!items.length && (
            <Browse key={String(outside)} items={items} hint="Buscar producto" label={(o) => o.product.name}>
              {(o) => (
                <Option
                  key={o.product.id}
                  product={o.product}
                  detail={
                    portions(o.product.portions) +
                    " por " +
                    saleUnit(o.product).one +
                    (outside ? "" : " · Hasta " + o.units + " para vender")
                  }
                  price={money(o.product.price)}
                  choose={() => {
                    pick(o);
                    setPrice((o.product.price / 100).toFixed(2));
                    setCost("");
                    setCount("1");
                  }}
                />
              )}
            </Browse>
          )}
          {!outside &&
            partial.map((o) => (
              <Text key={o.product.id} style={s.small}>
                {o.product.name} · Hay {portions(o.available)} y necesitas {o.product.portions}.
              </Text>
            ))}
          {options.some((o) => !o.available) && (
            <GhostButton
              label={outside ? "Volver al inventario" : "Lo preparé fuera de SOMA"}
              onPress={() => toggle(!outside)}
            />
          )}
          {!outside && !items.length && canSchedule && (
            <GhostButton label="Tomar pedido" onPress={schedule} />
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
