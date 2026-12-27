import { useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { api, type Session } from "../api";
import { s, Eyebrow } from "../member/ui";
import { DateField, Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Browse } from "./Browse";
import { BusinessInput } from "./BusinessInput";
import { PurchaseRow } from "./PurchaseRow";
import { Amount } from "./MoneyRows";
import { money, portions, latest, type Workshop, type Recipe } from "./model";
import { stockAmount } from "./purchaseReview";
import { batchInput, suggestedYield } from "./stockBatch";

type Review = {
  supplies: { name: string; supplier: string; amount: number; unit: string; missing: number }[];
} & (
  | { missing: true }
  | {
      missing: false;
      total: number;
      materials: number;
      labor: number;
      extras: number;
      output: { name: string; amount: number; cents: number; recipe: string }[];
    }
);
type Props = {
  data: Workshop;
  session: Session;
  close: () => void;
  buy: () => void;
  saved: (sell: boolean, productRecipe?: string) => void;
};

export function StockBatchSheet({ data, session, close, buy, saved }: Props) {
  useMovementDraft(true);
  const today = data.stock.today ?? todayEcuador();
  const [recipe, pick] = useState<Recipe>();
  const [count, setCount] = useState("1");
  const [actual, setActual] = useState<string>();
  const [expiry, setExpiry] = useState("");
  const [review, setReview] = useState<Review>();
  const [done, finish] = useState(false);
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const [busy, wait] = useState(false);
  const pending = useRef(false);
  const [error, fail] = useState("");
  const suggested = suggestedYield(count, recipe?.portions ?? 0);
  const produced = actual ?? suggested;
  const output = review && !review.missing ? review.output.find((o) => o.recipe === recipe?.id) : undefined;
  const available = output
    ? output.amount +
      data.stock.lots.reduce(
        (sum, l) => sum + (l.recipe === output.recipe && (!l.expiry || l.expiry >= today) ? l.remaining : 0),
        0,
      )
    : 0;
  const canSell =
    output && latest(data.products).some((p) => p.recipe === output.recipe && p.portions <= available);
  function back() {
    if (pending.current) return;
    fail("");
    if (done) saved(false);
    else if (review) setReview(undefined);
    else if (recipe) pick(undefined);
    else close();
  }
  async function submit(expectedCost?: number) {
    if (pending.current || !recipe) return;
    Keyboard.dismiss();
    fail("");
    wait(true);
    pending.current = true;
    try {
      const body = batchInput(recipe.id, data.stock.version, count, produced, expiry, today);
      const response = await api<Review>("business/stock-batch", session, {
        ...body,
        confirm: expectedCost !== undefined,
        expectedCost,
      });
      setReview(response);
      if (expectedCost !== undefined && !response.missing) finish(true);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Comprueba el historial antes de volver a intentarlo.");
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title={done ? "Tanda guardada" : "Preparar para vender"}
      pageKey={done ? "done" : review ? "review" : (recipe?.id ?? "list")}
      onClose={back}
    >
      {!recipe ? (
        <>
          <Eyebrow>Elige una receta</Eyebrow>
          <Text style={s.text}>
            Puedes revisar si te alcanza para cocinar. Guarda la tanda cuando esté lista.
          </Text>
          <Browse items={latest(data.recipes)} hint="Buscar receta" label={(r) => r.name}>
            {(r) => (
              <PurchaseRow
                key={r.id}
                icon="restaurant-outline"
                title={r.name}
                hint={portions(r.portions) + " por tanda"}
                onPress={() => {
                  pick(r);
                  setCount("1");
                  setActual(undefined);
                  setExpiry("");
                }}
              />
            )}
          </Browse>
        </>
      ) : done && output ? (
        <>
          <Eyebrow>En inventario</Eyebrow>
          <Text style={s.title}>
            {recipe.name} · {portions(output.amount)}
          </Text>
          <Text style={s.text}>Ya descontamos los ingredientes. Tu caja sigue igual.</Text>
          {canSell ? (
            <PrimaryButton label="Vender ahora" onPress={() => saved(true)} />
          ) : (
            <>
              <Text style={s.small}>
                Para vender estas porciones, crea una presentación que puedas completar con lo disponible. Ya
                seleccionamos la receta.
              </Text>
              <PrimaryButton
                label="Crear producto con esta receta"
                onPress={() => saved(false, output.recipe)}
              />
            </>
          )}
          <GhostButton label="Ver inventario" onPress={back} />
        </>
      ) : !review ? (
        <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text style={s.title}>{recipe.name}</Text>
            <Text style={s.text}>
              Una tanda es preparar la receta una vez. Rinde {portions(recipe.portions)}.
            </Text>
          </View>
          <Field label="¿Cuántas tandas preparaste?">
            <BusinessInput
              accessibilityLabel="Tandas"
              keyboardType="number-pad"
              selectTextOnFocus
              value={count}
              onChangeText={(v) => {
                setCount(v);
                setActual(undefined);
                fail("");
              }}
            />
          </Field>
          <Field
            label="¿Cuántas porciones salieron en total?"
            hint="Ajusta la cantidad si salieron más o menos. Se usarán los ingredientes de las tandas completas."
          >
            <BusinessInput
              accessibilityLabel="Porciones obtenidas"
              keyboardType="number-pad"
              selectTextOnFocus
              value={produced}
              onChangeText={(v) => {
                setActual(v);
                fail("");
              }}
            />
          </Field>
          <Field label="Caducidad del lote (opcional)">
            <DateField today={today} optional min={today} value={expiry} onChange={setExpiry} />
          </Field>
          {!!error && <FormError text={error} />}
          <PrimaryButton label="Revisar ingredientes y costo" busy={busy} onPress={() => void submit()} />
          <GhostButton label="Cambiar receta" onPress={back} />
        </View>
      ) : (
        <>
          <View style={{ gap: 4 }}>
            <Eyebrow>{count === "1" ? "Una tanda" : count + " tandas"}</Eyebrow>
            <Text style={s.title}>
              {recipe.name} · {portions(Number(produced))}
            </Text>
          </View>
          {review.missing ? (
            <FormError text="Faltan ingredientes. Aún no se descontó nada." />
          ) : (
            <Eyebrow>Se descontará del inventario</Eyebrow>
          )}
          {review.supplies
            .filter((x) => !review.missing || x.missing)
            .map((x, i) => (
              <View key={i} style={{ gap: 3 }}>
                <Text style={s.label}>
                  {x.name} · {x.missing ? "Faltan " : ""}
                  {stockAmount((x.missing || x.amount) / 100, x.unit)}
                </Text>
                <Text style={s.small}>{x.supplier}</Text>
              </View>
            ))}
          {review.missing ? (
            <GhostButton label="Ir a compras" onPress={buy} />
          ) : (
            <>
              <View style={s.divider} />
              <Amount label="Ingredientes" value={review.materials} />
              <Amount label="Trabajo" value={review.labor} />
              <Amount label="Otros costos" value={review.extras} />
              <Amount label="Costo total" value={review.total} strong />
              <Text style={s.small}>
                Usamos las cantidades y los tiempos de tu receta. El empaque se suma al vender.
              </Text>
              {review.output.length > 1 && (
                <>
                  <Eyebrow>Se guarda cada preparación</Eyebrow>
                  {review.output.map((o) => (
                    <Amount key={o.recipe} label={o.name + " · " + portions(o.amount)} value={o.cents} />
                  ))}
                </>
              )}
              {output && (
                <Text style={s.label}>
                  {recipe.name} · {money(Math.round(output.cents / output.amount))} por porción aprox.
                </Text>
              )}
              {!!expiry && <Text style={s.small}>Caducidad para todos los lotes · {expiry}</Text>}
              {!!error && <FormError text={error} />}
              <PrimaryButton
                busy={busy}
                label="Guardar en inventario"
                onPress={() =>
                  show({
                    title: "¿Terminaste de preparar?",
                    tone: "forest",
                    message: recipe.name + " · " + portions(Number(produced)),
                    details: [{ label: "Costo total", value: money(review.total), highlight: true }],
                    note:
                      "Se descontarán los ingredientes y se guardarán las porciones" +
                      (review.output.length > 1 ? " y los sobrantes de las subrecetas" : "") +
                      ". Tu caja queda igual.",
                    actions: [
                      { label: "Volver", tone: "cancel" },
                      { label: "Confirmar tanda", tone: "primary", onPress: () => void submit(review.total) },
                    ],
                  })
                }
              />
            </>
          )}
          <GhostButton label="Corregir cantidades" onPress={back} />
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
