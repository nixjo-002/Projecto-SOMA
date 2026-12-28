import SomaDialog from "../components/SomaDialog";
import { useState } from "react";
import { Text } from "react-native";
import { api, type Session } from "../api";
import { Field, Sheet, PrimaryButton, GhostButton, FormError } from "../member/finance/kit";
import { s } from "../member/ui";
import { BusinessInput } from "./BusinessInput";
import { Choice } from "./Browse";
import { Details } from "./Details";
import { latest, money, numberField, type Quote, type Workshop } from "./model";
import { paid, type Order } from "./orders";
import { useMovementDraft } from "../updateAccess";

const usd = (cents: number) => (cents / 100).toFixed(2);

export function AmendOrder({
  order,
  plan,
  data,
  session,
  back,
  close,
  saved,
}: {
  order: Order;
  plan: Quote;
  data: Workshop;
  session: Session;
  back: () => void;
  close: () => void;
  saved: () => void;
}) {
  useMovementDraft(true);
  const [notes, note] = useState(order.notes);
  const [customer, choose] = useState(order.customer);
  const [product, select] = useState(plan.product.id);
  const [count, quantity] = useState(String(order.quantity));
  const [price, charge] = useState(usd(plan.price - (plan.extra?.charge ?? 0)));
  const [extra, name] = useState(plan.extra?.name ?? "");
  const [extraCost, cost] = useState(usd(plan.extra?.cost ?? 0));
  const [extraPrice, add] = useState(usd(plan.extra?.charge ?? 0));
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [removing, remove] = useState(false);
  const [discard, ask] = useState<"close" | "back">();
  const form = JSON.stringify([notes, customer, product, count, price, extra, extraCost, extraPrice]);
  const [initial] = useState(form);
  function leave(target: "close" | "back") {
    if (form !== initial) ask(target);
    else if (target === "close") close();
    else back();
  }
  const cartPayments = order.cart
    ? (data.salePayments ?? []).filter((p) => p.cart === order.cart).length
    : undefined;
  const [preview, show] = useState<Quote>();
  const lines = order.cart ? data.orders.filter((o) => o.cart === order.cart) : [order];
  const editable = order.status === "confirmed";
  const options = latest(data.products).filter((p) => p.recipe);
  if (!options.some((p) => p.id === plan.product.id)) options.unshift(plan.product);
  const other = lines.reduce((n, l) => n + (l.quote === order.quote ? 0 : l.sale), 0);
  const received = lines.reduce((n, l) => n + paid(l), 0);
  const net = removing ? 0 : (preview?.sale ?? plan.sale) - (order.discount ?? 0);
  function draft() {
    if (!editable) return;
    const selected = options.find((p) => p.id === product);
    const recipe = data.recipes.find((r) => r.id === selected?.recipe);
    if (!recipe) throw Error("Revisa la receta de este producto.");
    const v = numberField(price, "Precio", true);
    const n = numberField(count, "Cantidad", false, 1, 10000);
    const item = extra.trim()
      ? {
          name: extra.trim(),
          cost: numberField(extraCost, "Costo adicional", true, 0),
          charge: numberField(extraPrice, "Precio adicional", true, 0),
        }
      : undefined;
    if (
      product === plan.product.id &&
      n === plan.quantity &&
      v === plan.price - (plan.extra?.charge ?? 0) &&
      item?.name === plan.extra?.name &&
      item?.charge === plan.extra?.charge &&
      item?.cost === plan.extra?.cost
    )
      return;
    return {
      product,
      quantity: n,
      price: v,
      goal: plan.goal,
      extra: item,
      replacement: true,
      save: false,
      offers: (product === plan.product.id ? plan.recipe : recipe).ingredients.map((i) => i.id),
    };
  }
  async function save() {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const line = removing ? undefined : draft();
      if (!preview) {
        if (!removing && !line && notes.trim() === order.notes && customer === order.customer)
          throw Error("Todavía no cambiaste el pedido.");
        const next = line ? await api<Quote>("business/quotes", session, line) : plan;
        if (next.sale - (order.discount ?? 0) <= 0 || next.sale - (order.discount ?? 0) < paid(order))
          throw Error(
            "El precio debe cubrir el descuento y lo cobrado en este producto. Si corresponde, registra primero la devolución.",
          );
        show(next);
        return;
      }
      await api("business/amend", session, {
        quote: order.quote,
        status: order.status,
        delivery: order.delivery,
        revision: order.revision ?? 0,
        version: data.stock.version,
        payments: order.entries.length,
        customer: removing ? order.customer : customer,
        notes: removing ? order.notes : notes,
        remove: removing,
        cartPayments,
        line: line ? { ...line, expectedCost: preview.cost } : undefined,
      });
      saved();
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      wait(false);
    }
  }
  function amount(label: string, value: string, change: (v: string) => void) {
    return (
      <Field label={label}>
        <BusinessInput
          accessibilityLabel={label}
          value={value}
          onChangeText={change}
          currency
          keyboardType="decimal-pad"
        />
      </Field>
    );
  }
  return (
    <Sheet
      visible
      busy={busy}
      pageKey={preview ? "review" : "edit"}
      title={preview ? "Revisar cambios" : "Modificar pedido"}
      subtitle={order.product}
      onClose={() => leave("close")}
      onBack={() => {
        if (preview) {
          show(undefined);
          remove(false);
          fail("");
        } else leave("back");
      }}
    >
      {discard && (
        <SomaDialog
          spec={{
            title: "¿Descartar los cambios?",
            message: "El pedido conservará los datos anteriores.",
            tone: "danger",
            actions: [
              { label: "Seguir editando", tone: "cancel" },
              { label: "Descartar cambios", tone: "danger", onPress: discard === "close" ? close : back },
            ],
          }}
          onClose={() => ask(undefined)}
        />
      )}
      {preview ? (
        <>
          <Text style={s.title}>
            {removing ? "Quitar del pedido · " : ""}
            {preview.quantity} × {preview.product.name}
          </Text>
          <Text style={s.text}>
            {data.customers.find((c) => c.id === customer)?.name} · {order.delivery.replace("T", " ")}
          </Text>
          {!!notes.trim() && <Text style={s.text}>{notes.trim()}</Text>}
          {preview.extra && (
            <Text style={s.small}>
              Adicional por producto · {preview.extra.name} · {money(preview.extra.charge)}
            </Text>
          )}
          <Text style={s.label}>Total anterior · {money(other + order.sale)}</Text>
          <Text style={s.title}>Nuevo total · {money(other + net)}</Text>
          <Text style={s.text}>
            Cobrado · {money(received)}
            {String.fromCharCode(10)}Pendiente · {money(other + net - received)}
          </Text>
          {!removing && !!order.discount && (
            <Text style={s.small}>Conservas el descuento de {money(order.discount)} de esta línea.</Text>
          )}
          {removing && (
            <Text style={s.small}>
              El producto quedará cancelado en el historial. Los demás conservarán sus horarios.
            </Text>
          )}
          {!removing && editable && (
            <Text style={s.small}>
              Tiempo de este producto · {plan.minutes} → {preview.minutes} min. Se comprobará el espacio en la
              agenda. Costo estimado · {money(preview.cost)}.
            </Text>
          )}
        </>
      ) : (
        <>
          {editable ? (
            <>
              <Field label="Producto y presentación">
                <Choice
                  items={options.map((p) => ({ key: p.id, label: p.name }))}
                  selected={product}
                  onPick={(key) => {
                    select(key);
                    charge(usd(options.find((p) => p.id === key)!.price));
                  }}
                />
              </Field>
              <Field label="Cantidad">
                <BusinessInput
                  accessibilityLabel="Cantidad"
                  keyboardType="number-pad"
                  value={count}
                  onChangeText={quantity}
                />
              </Field>
              {amount("Precio por producto sin adicional (USD)", price, charge)}
              <Details label="Adorno o adicional por producto" initiallyOpen={!!extra}>
                <Field label="Nombre · Déjalo vacío para quitarlo">
                  <BusinessInput value={extra} maxLength={90} onChangeText={name} />
                </Field>
                {!!extra.trim() && (
                  <>
                    {amount("Cuánto te cuesta (USD)", extraCost, cost)}
                    {amount("Cuánto cobras (USD)", extraPrice, add)}
                  </>
                )}
              </Details>
            </>
          ) : (
            <Text style={s.small}>
              {order.status === "ready" ? "El pedido ya está listo." : "La preparación ya empezó."} Puedes actualizar las indicaciones sin alterar los consumos.
            </Text>
          )}
          {lines.every((o) => o.status === "confirmed") && (
            <Details label="Cliente del pedido completo">
              <Choice
                items={data.customers
                  .filter((c) => c.id !== data.shop.id)
                  .map((c) => ({ key: c.id, label: c.name + " " + c.phone }))}
                selected={customer}
                onPick={choose}
              />
            </Details>
          )}
          <Field label="Indicaciones">
            <BusinessInput multiline maxLength={500} value={notes} onChangeText={note} />
          </Field>
        </>
      )}
      <FormError text={error} />
      <PrimaryButton
        label={removing ? "Confirmar y quitar producto" : preview ? "Guardar cambios" : "Revisar cambios"}
        busy={busy}
        onPress={save}
      />
      {!preview && editable && lines.length > 1 && cartPayments === 0 && (
        <GhostButton
          label="Quitar este producto"
          disabled={busy}
          onPress={() => {
            remove(true);
            show(plan);
            fail("");
          }}
        />
      )}
      {preview && (
        <GhostButton
          label="Volver a editar"
          disabled={busy}
          onPress={() => {
            show(undefined);
            remove(false);
            fail("");
          }}
        />
      )}
    </Sheet>
  );
}
