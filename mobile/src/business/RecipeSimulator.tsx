import type { SalePlan } from "./quotePlan";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { Eyebrow, Hero, s } from "../member/ui";
import { Field, GhostButton, PrimaryButton, TextBox } from "../member/finance/kit";
import { money, portions, type Recipe } from "./model";
import { marginLabel, defaultScenario, production, simulate, type Scenario } from "./simulation";

type Costs = {
  cost: number;
  active: number;
  waiting: number;
  labor: number;
  materials: number;
  extras: number;
};
type Load = { key: string; data?: Costs; error?: string };

function useCosts(session: Session, recipe: Recipe, batches: number) {
  const [load, setLoad] = useState<Load>();
  const [attempt, retry] = useState(0);
  // Todas las cantidades de una misma tanda requieren la misma producción.
  const first = (batches - 1) * recipe.portions + 1;
  const path = "business/recipes/" + recipe.id + "/cost" + (batches > 1 ? "/" + first : "");
  const key = path + "#" + attempt;
  useEffect(() => {
    if (!batches || load?.key === key) return;
    let live = true;
    const timer = setTimeout(
      () => {
        api<Costs>(path, session)
          .then((data) => {
            if (live) setLoad({ key, data });
          })
          .catch((e) => {
            if (live)
              setLoad({ key, error: e instanceof Error ? e.message : "No se pudo calcular el costo." });
          });
      },
      batches === 1 ? 0 : 250,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, path, session, batches, load?.key]);
  return { current: load?.key === key ? load : undefined, retry: () => retry(attempt + 1) };
}
export function RecipeSimulator({
  recipe,
  session,
  fields,
  quote,
  change,
}: {
  recipe: Recipe;
  session: Session;
  fields: Scenario;
  quote: (plan: SalePlan) => void;
  change: (values: Scenario) => void;
}) {
  const [previous, remember] = useState<number>();
  const [details, show] = useState(false);
  const plan = production(fields.quantity, recipe.portions);
  const { current, retry } = useCosts(session, recipe, plan?.batches ?? 0);
  const costs = current?.data;
  const estimate = plan && costs ? simulate(costs.cost, plan.count, fields) : null;
  const result = estimate?.result;
  function input(key: keyof Scenario, label: string) {
    return (
      <View style={{ flex: 1 }}>
        <Field label={label}>
          <TextBox
            accessibilityLabel={label}
            keyboardType={key === "price" ? "decimal-pad" : "number-pad"}
            selectTextOnFocus
            value={fields[key]}
            placeholder={key === "price" ? "0.00" : undefined}
            maxLength={10}
            onChangeText={(value) => {
              remember(undefined);
              change({ ...fields, [key]: value });
            }}
          />
        </Field>
      </View>
    );
  }
  return (
    <>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {input("quantity", "Porciones a vender")}
        {input("price", "Precio de lista ($)")}
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {input("discount", "Descuento (%)")}
        {input("goal", "Margen meta (%)")}
      </View>
      {!plan ? (
        <Text style={s.text}>Indica de 1 a 10 000 porciones enteras.</Text>
      ) : current?.error ? (
        <>
          <Text style={s.text}>{current.error}</Text>
          <GhostButton label="Reintentar" onPress={retry} />
        </>
      ) : !costs ? (
        <ActivityIndicator color={brand.forest} accessibilityLabel="Calculando costos" />
      ) : !estimate ? (
        <Text style={s.text}>Ingresa porcentajes enteros de 0 a 99.</Text>
      ) : (
        <>
          <Hero>
            <Eyebrow light>
              {result
                ? result.net < 0
                  ? "Pérdida estimada"
                  : result.net === 0
                    ? "Punto de equilibrio"
                    : "Ganancia estimada"
                : "Costo de producción"}
            </Eyebrow>
            <Text accessibilityLiveRegion="polite" style={[s.title, { color: "white", fontSize: 32 }]}>
              {money(result ? Math.abs(result.net) : costs.cost)}
            </Text>
            {result && (
              <>
                <Text style={[s.text, { color: "white" }]}>
                  Venta {money(result.sale)} · Costo {money(costs.cost)}
                </Text>
                <Text style={[s.label, { color: result.meets ? "white" : brand.goldSoft }]}>
                  Margen {marginLabel(result.margin, Number(fields.goal))} ·{" "}
                  {result.meets ? "Meta alcanzada" : "Por debajo de la meta"}
                </Text>
              </>
            )}
            <Text style={[s.small, { color: "white" }]}>
              {plan.batches === 1 ? "1 tanda" : plan.batches + " tandas"} de {portions(recipe.portions)} ·{" "}
              {plan.spare
                ? plan.spare === 1
                  ? "Sobra 1 porción"
                  : "Sobran " + plan.spare + " porciones"
                : "Sin sobrantes"}
            </Text>
          </Hero>
          {!result && !!fields.price && (
            <Text style={s.text}>
              Ingresa hasta $100,000.00 con dos decimales como máximo. El precio con descuento debe ser de al
              menos $0.01.
            </Text>
          )}
          {result && Number(fields.discount) > 0 && (
            <Text style={s.label}>
              Cobras {money(result.unit)} por porción · Descuento total {money(result.lost)}
            </Text>
          )}
          <View style={{ backgroundColor: brand.paper, borderRadius: 16, padding: 14, gap: 6 }}>
            <Eyebrow>Precio de lista por porción</Eyebrow>
            <View style={s.row}>
              <Text style={[s.text, { flex: 1 }]}>Cubrir costos</Text>
              <Text style={s.label}>{money(estimate.minimum)}</Text>
            </View>
            {Number(fields.goal) > 0 && (
              <View style={s.row}>
                <Text style={[s.text, { flex: 1 }]}>Margen del {Number(fields.goal)} %</Text>
                <Text style={s.amount}>{money(estimate.suggested)}</Text>
              </View>
            )}
            {Number(fields.discount) > 0 && (
              <Text style={s.small}>
                Precios calculados para ofrecer un {Number(fields.discount)} % de descuento.
              </Text>
            )}
            {estimate.suggested > 10000000 ? (
              <Text style={s.text}>La meta supera el precio máximo. Revisa el margen o el descuento.</Text>
            ) : result?.list === estimate.suggested ? (
              previous !== undefined && (
                <GhostButton
                  label={"Volver a " + money(previous)}
                  onPress={() => {
                    change({ ...fields, price: (previous / 100).toFixed(2) });
                    remember(undefined);
                  }}
                />
              )
            ) : (
              <GhostButton
                label={"Probar " + money(estimate.suggested)}
                onPress={() => {
                  remember(result?.list);
                  change({ ...fields, price: (estimate.suggested / 100).toFixed(2) });
                }}
              />
            )}
          </View>
          {result && (
            <PrimaryButton
              label="Preparar cotización"
              onPress={() =>
                quote({
                  count: plan.count,
                  list: result.list,
                  unit: result.unit,
                  profit: result.net,
                  goal: Number(fields.goal),
                  discount: Number(fields.discount),
                })
              }
            />
          )}
          <GhostButton
            label={details ? "Ocultar desglose" : "Desglosar costo · " + money(costs.cost)}
            onPress={() => show(!details)}
          />
          {details && (
            <View style={{ gap: 10 }}>
              {(
                [
                  ["Ingredientes", costs.materials],
                  ["Trabajo · " + costs.active + " min", costs.labor],
                  ["Otros costos", costs.extras],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={s.row}>
                  <Text style={[s.text, { flex: 1 }]}>{label}</Text>
                  <Text style={s.label}>{money(value)}</Text>
                </View>
              ))}
              <Text style={s.small}>
                Espera · {costs.waiting} min sin cargo de mano de obra.
                {recipe.components?.length ? " Incluye las tandas completas de subrecetas." : ""}
              </Text>
            </View>
          )}
          <Text style={s.small}>
            Se costean tandas completas a los precios de esta versión. Solo se cobran las porciones vendidas.
            Sin empaque. El precio con descuento se redondea por porción.
          </Text>
        </>
      )}
      <GhostButton
        label="Restablecer simulación"
        onPress={() => {
          change(defaultScenario(recipe.portions));
          show(false);
          remember(undefined);
        }}
      />
    </>
  );
}
