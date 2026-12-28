import { useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { api, type Session } from "../api";
import { s, Eyebrow } from "../member/ui";
import { DateField, Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { todayEcuador } from "../member/finance/input";
import { useMovementDraft } from "../updateAccess";
import { Browse } from "./Browse";
import { BusinessInput } from "./BusinessInput";
import { Breakdown } from "./PanelSummary";
import { ItemIcon } from "./ItemIcon";
import { brand, space, radius, typography, control } from "../brand";
import { palette } from "./panelIdentity";
import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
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
  initialRecipe?: string;
  data: Workshop;
  session: Session;
  close: () => void;
  buy: () => void;
  saved: (sell: boolean, productRecipe?: string) => void;
};

export function StockBatchSheet({ initialRecipe, data, session, close, buy, saved }: Props) {
  useMovementDraft(true);
  const colors = palette(data.identity?.theme);
  const today = data.stock.today ?? todayEcuador();
  const [recipe, pick] = useState<Recipe | undefined>(() => data.recipes.find((r) => r.id === initialRecipe));
  const [count, setCount] = useState("1");
  const [actual, setActual] = useState<string>();
  const [expiry, setExpiry] = useState("");
  const [review, setReview] = useState<Review>();
  const [done, finish] = useState(false);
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
    if (done) saved(!!initialRecipe && !!canSell);
    else if (review) setReview(undefined);
    else if (recipe && !initialRecipe) pick(undefined);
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
      title={done ? "Tanda guardada" : review ? "Revisar tanda" : recipe ? "Tu producción" : "Preparar para vender"}
      pageKey={done ? "done" : review ? "review" : (recipe?.id ?? "list")}
      onClose={done ? back : close}
      onBack={recipe && !done ? back : undefined}
    >
      {!recipe ? (
        <>
          <Eyebrow>Elige una receta</Eyebrow>
          <Text style={s.text}>
            Puedes revisar si te alcanza para cocinar. Guarda la tanda cuando esté lista.
          </Text>
          <Browse items={latest(data.recipes)} hint="Buscar receta" label={(r) => r.name}>
            {(r) => (
              <Tap
                key={r.id}
                accessibilityRole="button"
                style={[s.row, { minHeight: control.target }]}
                onPress={() => {
                  pick(r);
                  setCount("1");
                  setActual(undefined);
                  setExpiry("");
                }}
              >
                <ItemIcon name={r.name} size={54} />
                <View style={{ flex: 1, gap: space.tight }}>
                  <Text style={s.label}>{r.name}</Text>
                  <Text style={s.small}>{portions(r.portions)} por tanda</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.color} />
              </Tap>
            )}
          </Browse>
        </>
      ) : done && output ? (
        <>
          <View style={s.row}>
            <ItemIcon name={recipe.name} size={72} />
            <Ionicons name="checkmark-circle" size={32} color={colors.color} />
          </View>
          <Eyebrow>En inventario</Eyebrow>
          <Text style={s.title}>
            {recipe.name} · {portions(output.amount)}
          </Text>
          <Text style={s.text}>Ya descontamos los ingredientes. Tu caja sigue igual.</Text>
          {canSell ? (
            <PrimaryButton label={initialRecipe ? "Volver a la venta" : "Vender ahora"} onPress={() => saved(true)} />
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
          <GhostButton label="Ver inventario" onPress={() => saved(false)} />
        </>
      ) : !review ? (
        <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 16 }}>
          <View style={s.row}>
            <ItemIcon name={recipe.name} size={72} />
            <View style={{ gap: space.tight, flex: 1 }}>
              <Text style={s.title}>{recipe.name}</Text>
              <Text style={s.text}>
                Una tanda es preparar la receta una vez. Rinde {portions(recipe.portions)}.
              </Text>
            </View>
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
          <GhostButton label={initialRecipe ? "Volver a la venta" : "Cambiar receta"} onPress={back} />
        </View>
      ) : (
        <>
          <View
            style={{
              backgroundColor: colors.wash,
              borderRadius: radius.card,
              padding: space.page,
              gap: space.medium,
            }}
          >
            <View style={s.row}>
              <ItemIcon name={recipe.name} size={74} />
              <View style={{ flex: 1, gap: space.tight }}>
                <Text style={[s.eyebrow, { color: colors.color }]}>
                  {Number(count) === 1 ? "Una tanda" : count + " tandas"}
                </Text>
                <Text style={s.title}>{recipe.name}</Text>
                <Text style={s.text}>{portions(Number(produced))}</Text>
              </View>
            </View>
            {output && !review.missing && review.output.length > 1 && (
              <View style={{ gap: space.tight }}>
                <Amount label="Tanda completa" value={review.total} />
                {review.output.filter((o) => o.recipe !== output.recipe).map((o) => (
                  <View key={o.recipe} style={[s.row, { alignItems: "flex-start" }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.text}>{o.name}</Text>
                      <Text style={s.small}>{portions(o.amount)} para otra preparación</Text>
                    </View>
                    <Text style={s.label}>−{money(o.cents)}</Text>
                  </View>
                ))}
                <View style={s.divider} />
                <Amount label="Producto terminado" value={output.cents} strong />
                <Text style={s.small}>El costo del sobrante queda en inventario hasta que lo uses.</Text>
              </View>
            )}
            {output && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: space.tight,
                }}
              >
                <Text style={[typography.label, { color: colors.deep }]}>Por porción aprox.</Text>
                <Text style={[typography.heading, { color: colors.color }]}>
                  {money(Math.round(output.cents / output.amount))}
                </Text>
              </View>
            )}
          </View>
          {review.missing ? (
            <FormError text="Faltan ingredientes. Aún no se descontó nada." />
          ) : (
            <Eyebrow>Se descontará del inventario</Eyebrow>
          )}
          {review.supplies
            .filter((x) => !review.missing || x.missing)
            .map((x, i) => (
              <View key={i} style={[s.row, { flexWrap: "wrap" }]}>
                <ItemIcon kind="supply" name={x.name} size={44} />
                <View style={{ flexGrow: 1, flexBasis: "40%" }}>
                  <Text style={s.label}>{x.name}</Text>
                  <Text style={s.small}>{x.supplier}</Text>
                </View>
                <Text style={[s.label, { color: x.missing ? brand.danger : colors.color }]}>
                  {x.missing ? "Faltan " : ""}
                  {stockAmount((x.missing || x.amount) / 100, x.unit)}
                </Text>
              </View>
            ))}
          {review.missing ? (
            <GhostButton label="Ir a compras" onPress={buy} />
          ) : (
            <>
              <View style={s.divider} />
              <Amount label="Costo de toda la tanda" value={review.total} strong />
              <Breakdown
                parts={[
                  { label: "Ingredientes", value: review.materials, color: colors.color },
                  { label: "Trabajo", value: review.labor, color: brand.gold },
                  { label: "Otros costos", value: review.extras, color: brand.finance },
                ]}
              />
              <Text style={s.small}>
                Usamos las cantidades y los tiempos de tu receta. El empaque se suma al vender.
              </Text>
              {!!expiry && <Text style={s.small}>Caducidad para todos los lotes · {expiry}</Text>}
              {!!error && <FormError text={error} />}
              <Text style={s.small}>
                Se descontarán los ingredientes y se guardarán las porciones
                {review.output.length > 1 ? " y los sobrantes de las subrecetas" : ""}. Tu caja queda igual.
              </Text>
              <PrimaryButton
                busy={busy}
                label="Guardar en inventario"
                onPress={() => void submit(review.total)}
              />
            </>
          )}
          <GhostButton label="Corregir cantidades" onPress={back} />
        </>
      )}
    </Sheet>
  );
}
