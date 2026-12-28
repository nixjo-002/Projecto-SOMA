import { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { api, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { s, Eyebrow } from "../member/ui";
import { Field, FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import { BusinessInput } from "./BusinessInput";
import { CounterGrid, CartRow } from "./CounterGrid";
import { palette } from "./panelIdentity";
import { orderEntry, saleUnit } from "./guidance";
import { money, portions, type Workshop } from "./model";
import {
  madeSeparately,
  manualRecipeCost,
  saleLineDraft,
  type LineDraft,
  counterTotal,
  directBalance,
  counterChoices,
  counterInput,
  capacity,
  cartItems,
  putLine,
  type Line,
  type Choice,
} from "./counterSale";

type Review = {
  sale: number;
  prepared: number;
  packaging: number;
  cost: number;
  profit: number;

  quote?: string;
};
type Props = {
  paused: boolean;
  initialProduct?: string;
  data: Workshop;
  session: Session;
  close: () => void;
  restock: () => void;
  prepare: (recipe: string | undefined, resume: (data: Workshop) => void) => void;
  schedule: () => void;
  saved: (quote: string) => void;
};
export function CounterSaleSheet({
  paused,
  initialProduct,
  data,
  session,
  close,
  restock,
  prepare,
  schedule,
  saved,
}: Props) {
  useMovementDraft(true);
  const inventory = data.stock.inventoryMode !== "off";
  const today = data.stock.today ?? todayEcuador();
  const options = useMemo(
    () => counterChoices(data.products, data.stock.lots, today),
    [data.products, data.stock.lots, today],
  );
  const canSchedule = orderEntry(data).kind === "order";
  const initial = initialProduct
    ? options.find(
        (o) => o.product.id === initialProduct && !o.product.recipe && (!o.product.stockOffer || o.units > 0),
      )
    : undefined;
  const [choice, pick] = useState<Choice | undefined>(initial);
  const [outside, toggle] = useState(
    initial
      ? !initial.available
      : !options.some((o) => o.units) && options.some((o) => !o.available && !o.product.stockOffer),
  );
  const [cart, setCart] = useState<Line[]>([]);
  const [basket, openBasket] = useState(false);
  const color = palette(data.identity?.theme).color;
  const amount = cart.reduce((n, l) => n + l.price * l.quantity, 0);
  const units = cart.reduce((n, l) => n + l.quantity, 0);
  const used = cart.reduce(
    (n, l) =>
      n + (l.choice.available && !l.choice.product.stockOffer ? l.quantity * l.choice.product.portions : 0),
    0,
  );

  const resaleCount = cart.reduce((n, l) => n + (l.choice.product.stockOffer ? l.quantity : 0), 0);
  const deductions = [
    used ? portions(used) : "",
    resaleCount ? resaleCount + (resaleCount === 1 ? " unidad comprada" : " unidades compradas") : "",
  ].filter(Boolean);
  const drafts = useRef(new Map<string, LineDraft>());
  const [count, setCount] = useState("1");
  const [price, setPrice] = useState(initial ? (initial.product.price / 100).toFixed(2) : "");
  const [cost, setCost] = useState("");
  const [fromRecipe, markRecipe] = useState(false);
  const [method, pay] = useState<"cash" | "transfer">("cash");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const pending = useRef(false);
  const product = choice?.product;
  const recipeEstimate = product && manualRecipeCost(data, product);
  const unit = product && saleUnit(product);
  const flexible = data.stock.inventoryMode === "flexible";
  const manual = options.filter(o => !o.product.stockOffer && (!o.available || (flexible && o.product.recipe)))
    .map(o => o.available ? madeSeparately(o) : o);
  const items = outside ? manual : options.filter(o => o.units);
  const partial = options.filter((o) => o.available && !o.units);
  const total = counterTotal(count, price);
  const recipeTotal = product && fromRecipe && !choice?.available
    ? manualRecipeCost(data, product, Number(count)) : undefined;
  const balance = product && !choice?.available
    ? directBalance(count, price, cost, product.packaging, recipeTotal) : null;
  function change(line: Line, review = false) {
    try {
      if (pending.current) return;
      const next = putLine(cart, line);
      drafts.current.delete(line.choice.product.id);
      setCart(next);
      if (!next.length) openBasket(false);
      else if (review) openBasket(true);
      pick(undefined);
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function edit(c: Choice, quick = false) {
    if (pending.current) return;
    const prior = cart.find((l) => l.choice.product.id === c.product.id);
    if(prior && !!prior.choice.available !== !!c.available){
      fail("Ya agregaste este producto con otro origen. Quítalo del carrito para cambiarlo.");
      return;
    }
    const price = prior?.price ?? c.product.price;
    if (quick && c.available && !drafts.current.has(c.product.id)) {
      change({ choice: c, quantity: (prior?.quantity ?? 0) + 1, price });
      return;
    }
    const estimate = c.available ? undefined : manualRecipeCost(data, c.product);
    const draft = saleLineDraft(c, drafts.current, estimate, prior);
    setCount(draft.count);
    setPrice(draft.price);
    markRecipe(draft.fromRecipe);
    setCost(draft.cost);
    pick({ ...c, units: capacity(c, cart) });
    fail("");
  }
  function back() {
    if (pending.current) return;
    fail("");
    if (choice) {
      drafts.current.set(choice.product.id, { count, price, cost, fromRecipe });
      pick(undefined);
    } else if (basket) openBasket(false);
    else exitSale();
  }
  function exitSale() {
    if (pending.current) return;
    if (!cart.length) close();
    else
      show({
        title: "¿Descartar el carrito?",
        tone: "danger",
        message: "Se quitarán los productos de esta venta. Tu caja queda igual.",
        actions: [
          { label: "Seguir vendiendo", tone: "cancel" },
          { label: "Descartar", tone: "danger", onPress: close },
        ],
      });
  }
  const request = useMemo(
    () =>
      basket && !choice && cart.length
        ? { items: cartItems(cart, data), method, version: data.stock.version }
        : undefined,
    [basket, cart, choice, data, method],
  );
  const [attempt, retry] = useState(0);
  const [estimate, setEstimate] = useState<{ request: typeof request; value?: Review; error?: string }>();
  const preview = estimate?.request === request ? estimate?.value : undefined;
  const problem = estimate?.request === request ? estimate?.error : undefined;
  useEffect(() => {
    if (!request) return;
    let active = true;
    const timer = setTimeout(() => {
      api<Review>("business/counter-cart", session, { ...request, confirm: false })
        .then((value) => {
          if (active) setEstimate({ request, value });
        })
        .catch((e: Error) => {
          if (active) setEstimate({ request, error: e.message });
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [request, session, attempt]);

  async function submit() {
    if (!request || !preview || pending.current) return;
    Keyboard.dismiss();
    pending.current = true;
    wait(true);
    fail("");
    try {
      const response = await api<Review>("business/counter-cart", session, {
        ...request,
        confirm: true,
        expectedCost: preview.cost,
      });
      if (!response.quote) throw new Error("Revisa el historial antes de repetir esta venta.");
      saved(response.quote);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Revisa el historial antes de repetir la venta.");
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  function sell() {
    if (!preview || pending.current) return;
    if (preview.profit >= 0) return void submit();
    show({
      title: "Vendes por debajo del costo",
      tone: "danger",
      message: "Perderás " + money(-preview.profit) + " en esta venta.",
      actions: [
        { label: "Ajustar precio", tone: "cancel" },
        { label: "Vender con pérdida", tone: "danger", onPress: () => void submit() },
      ],
    });
  }
  // Al volver de una tanda, conserva cantidad y precio pero usa las existencias actualizadas.
  function resume(data: Workshop) {
    const items = counterChoices(data.products, data.stock.lots, data.stock.today ?? todayEcuador());
    const fresh = items.find((o) => o.product.id === choice?.product.id);
    toggle(false);
    if (fresh?.units) {
      pick(fresh);
      markRecipe(false);
      setCost("");
      fail("");
    } else if (choice) {
      drafts.current.set(choice.product.id, { count, price, cost, fromRecipe });
      pick(undefined);
      fail("Aún no hay suficientes porciones para esa presentación.");
    }
  }
  if (paused) return null;
  return (
    <Sheet
      visible
      busy={busy}
      fullHeight
      title="Vender ahora"
      pageKey={product?.id ?? (basket ? "basket" : String(outside))}
      footer={
        !choice &&
        !basket &&
        cart.length > 0 && (
          <PrimaryButton
            label={"Ver carrito (" + units + ") · " + money(amount)}
            onPress={() => {
              fail("");
              openBasket(true);
            }}
          />
        )
      }
      onClose={exitSale}
      onBack={choice || basket ? back : undefined}
    >
      {choice && product && unit ? (
        <>
          <View style={{ gap: 4 }}>
            {choice.separate && <Text style={s.label}>Preparado aparte · Las porciones registradas se conservan.</Text>}
            <Eyebrow>{choice.available ? "Del inventario" : inventory ? "Sin descontar existencias" : "Venta directa"}</Eyebrow>
            <Text style={s.title}>{product.name}</Text>
            <Text style={s.text}>
              {product.recipe
                ? portions(product.portions) + " por " + unit.one
                : product.stockOffer
                  ? "Costo automático según tus compras"
                  : "Precio y costo por " + unit.one}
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
              {fromRecipe && recipeEstimate !== undefined ? (
                <View style={{ gap: 4 }}>
                  <Text style={s.label}>
                    Costo de receta · {recipeTotal !== undefined && Number(count) > 1
                      ? money(recipeTotal) + " en total"
                      : money(recipeEstimate) + " por " + unit.one}
                  </Text>
                  <Text style={s.small}>Repartimos el costo de la tanda completa entre todas las porciones.</Text>
                  <GhostButton label="Ajustar costo para esta venta" onPress={() => markRecipe(false)} />
                </View>
              ) : (
                <>
                  <Field label={"Costo por " + unit.one + " sin empaque (USD)"}>
                    <BusinessInput
                      currency
                      selectTextOnFocus
                      accessibilityLabel="Costo sin empaque"
                      keyboardType="decimal-pad"
                      value={cost}
                      onChangeText={(v) => {
                        setCost(v);
                        fail("");
                      }}
                    />
                  </Field>
                  {recipeEstimate !== undefined ? (
                    <GhostButton label={"Usar receta · " + money(recipeEstimate)} onPress={() => {
                      setCost((recipeEstimate / 100).toFixed(2));
                      markRecipe(true);
                      fail("");
                    }} />
                  ) : (
                    <Text style={s.small}>
                      {product.recipe ? "Incluye ingredientes y trabajo." : "Indica cuánto pagaste por una unidad."}
                    </Text>
                  )}
                </>
              )}
            </>
          )}
          {!!product.packaging && (
            <Text style={s.small}>
              Empaque · {money(product.packaging)} por {unit.one}
            </Text>
          )}
          {balance && (
            <View style={{ gap: 4 }} accessibilityLiveRegion="polite">
              <Text style={s.small}>
                Venta {money(balance.sale)} · Costo total {money(balance.totalCost)}
              </Text>
              <Text style={s.label}>
                {balance.profit < 0
                  ? "Perderías "
                  : balance.profit === 0
                    ? "Cubres el costo exacto"
                    : "Te quedarían "}
                {balance.profit !== 0 ? money(Math.abs(balance.profit)) : ""}
              </Text>
            </View>
          )}
          {!!error && <FormError text={error} />}
          <PrimaryButton
            label={"Guardar en carrito" + (total === null ? "" : " · " + money(total))}
            onPress={() => {
              try {
                const {
                  quantity,
                  price: unitPrice,
                  unitCost,
                } = counterInput(choice, count, price, cost, method, data.stock.version);
                change({ choice, quantity, price: unitPrice, unitCost, fromRecipe }, true);
              } catch (e) {
                fail((e as Error).message);
              }
            }}
          />
          {inventory && product.recipe && !choice.available && !cart.length && (
            <GhostButton label="Preparar y descontar ingredientes" onPress={() => prepare(product.recipe!, resume)} />
          )}
        </>
      ) : basket ? (
        <>
          <View style={s.row}>
            <Text style={[s.title, { flex: 1 }]}>Tu carrito</Text>
            <Text style={[s.title, { color }]}>{money(amount)}</Text>
          </View>
          {cart.map((l) => (
            <CartRow
              key={l.choice.product.id}
              line={l}
              color={color}
              cart={cart}
              edit={() => edit(l.choice)}
              change={(quantity) => change({ ...l, quantity })}
            />
          ))}
          <GhostButton label="Agregar más productos" onPress={back} />
          <Text style={s.label}>¿Cómo te pagaron?</Text>
          <Segmented
            adaptive
            value={method}
            onChange={(v) => {
              if (!pending.current) pay(v);
            }}
            options={[
              { label: "Efectivo", value: "cash" },
              { label: "Transferencia", value: "transfer" },
            ]}
          />
          {preview && (
            <>
              <Text style={s.label}>
                Costo {money(preview.cost)} · {preview.profit < 0 ? "Pérdida" : "Ganancia"}{" "}
                {money(Math.abs(preview.profit))}
              </Text>
              {!!preview.packaging && (
                <Text style={s.small}>Incluye {money(preview.packaging)} de empaque.</Text>
              )}
              <Text style={s.small}>
                {deductions.length
                  ? "Se descontarán " + deductions.join(" y ") + " del inventario."
                  : inventory ? "El inventario queda igual." : ""}{" "}
                Registra la venta solo si ya cobraste y entregaste todo.
              </Text>
            </>
          )}
          <FormError text={problem || error} />
          {problem ? (
            <GhostButton
              label="Recalcular"
              onPress={() => {
                setEstimate(undefined);
                retry((n) => n + 1);
              }}
            />
          ) : (
            <PrimaryButton
              busy={busy}
              disabled={!preview}
              label={
                !preview
                  ? "Calculando costo…"
                  : preview.profit < 0
                    ? "Revisar pérdida"
                    : "Registrar venta · " + money(preview.sale)
              }
              onPress={sell}
            />
          )}
        </>
      ) : (
        <>
          <View style={{ gap: 4 }}>
            <Eyebrow>{outside ? "Venta directa" : "Listo para vender"}</Eyebrow>
            <Text style={s.text}>
              {outside
                ? "Revisa el costo por unidad. Puedes ajustarlo para esta venta." + (inventory ? " Esta venta no descuenta existencias." : "")
                : items.length
                  ? "Toca un producto para sumar una unidad. Puedes ajustar el precio en el carrito."
                  : "Aún no hay productos listos para entregar."}
            </Text>
          </View>
          {!!error && <FormError text={error} />}
          {inventory && !cart.length && !!data.recipes.length && !options.some((o) => o.units) && (
            <GhostButton label="Preparar con mis ingredientes" onPress={() => prepare(undefined, resume)} />
          )}
          <CounterGrid
            key={String(outside)}
            items={items}
            cart={cart}
            session={session}
            color={color}
            add={(c) => edit(c, true)}
          />
          {!outside &&
            partial.map((o) => (
              <Text key={o.product.id} style={s.small}>
                {o.product.name} · Hay {portions(o.available)} y necesitas {o.product.portions}.
              </Text>
            ))}
          {!cart.length && options.some((o) => o.product.stockOffer && !o.units) && (
            <>
              <Text style={s.small}>
                Sin unidades disponibles ·{" "}
                {options
                  .filter((o) => o.product.stockOffer && !o.units)
                  .slice(0, 3)
                  .map((o) => o.product.name)
                  .join(", ")}
              </Text>
              <GhostButton label="Registrar compra" onPress={restock} />
            </>
          )}
          {manual.length > 0 && options.some((o) => o.available) && (
            <GhostButton
              label={outside ? "Volver al inventario" : flexible ? "Lo preparé aparte · Sin descontar" : "Ver productos sin descontar"}
              onPress={() => {
                toggle(!outside);
                fail("");
              }}
            />
          )}
          {!cart.length && canSchedule && (
            <GhostButton label="Tomar pedido para después" onPress={schedule} />
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
