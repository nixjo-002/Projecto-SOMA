import { BusinessInput } from "./BusinessInput";
import { FinancialSummary, AmountRow } from "./FinancialSummary";
import type { SalePlan } from "./quotePlan";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View, useWindowDimensions } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { s } from "../member/ui";
import { Chips, Field, GhostButton, PrimaryButton } from "../member/finance/kit";
import { money, portions, type Recipe } from "./model";
import { defaultScenario, production, simulate, type Scenario } from "./simulation";

type Costs = {
  cost: number;
  active: number;
  waiting: number;
  labor: number;
  materials: number;
  extras: number;
};
type Load = { key: string; data?: Costs; error?: string };

export function useCosts(session: Session, recipe: Recipe | undefined, batches: number) {
  const [load, setLoad] = useState<Load>();
  const [attempt, retry] = useState(0);
  // Todas las cantidades de una misma tanda requieren la misma producción.
  const first = (batches - 1) * (recipe?.portions ?? 0) + 1;
  const path = recipe ? "business/recipes/" + recipe.id + "/cost" + (batches > 1 ? "/" + first : "") : "";
  const key = path + "#" + attempt;
  useEffect(() => {
    if (!path || !batches || load?.key === key) return;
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
  const { width, fontScale } = useWindowDimensions();
  const row = width / fontScale >= 350;
  const [options, configure] = useState(false);
  const [comparison, compare] = useState<{ fields: Scenario; net?: number }>();
  const [previous, remember] = useState<number>();
  const [details, show] = useState(false);
  const plan = production(fields.quantity, recipe.portions);
  const { current, retry } = useCosts(session, recipe, plan?.batches ?? 0);
  const costs = current?.data;
  const estimate = plan && costs ? simulate(costs.cost, plan.count, fields) : null;
  const result = estimate?.result;
  function input(key: keyof Scenario, label: string) {
    return (
      <View style={row ? { flex: 1 } : undefined}>
        <Field label={label}>
          <BusinessInput
            accessibilityLabel={label}
            keyboardType={key === "price" ? "decimal-pad" : "number-pad"}
            selectTextOnFocus
            value={fields[key]}
            placeholder={key === "price" ? "0.00" : undefined}
            maxLength={10}
            onChangeText={(value) => {
              compare(undefined);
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
      <Text style={s.label}>¿Cuántas porciones quieres vender?</Text>
      <Chips
        items={[1, 2]
          .filter((n) => n * recipe.portions <= 10000)
          .map((n) => ({
            key: String(n * recipe.portions),
            label: (n === 1 ? "Una tanda" : "Dos tandas") + " · " + n * recipe.portions,
          }))}
        selected={fields.quantity}
        onPick={(quantity) => {
          compare(undefined);
          remember(undefined);
          change({ ...fields, quantity });
        }}
      />
      <View style={{ flexDirection: row ? "row" : "column", gap: 12 }}>
        {input("quantity", "Porciones")}
        {input("price", "Precio por porción ($)")}
      </View>
      {!fields.price && estimate && estimate.suggested <= 10000000 && (
        <>
          <PrimaryButton
            label={"Probar " + money(estimate.suggested) + " por porción"}
            onPress={() => {
              compare(undefined);
              remember(undefined);
              change({ ...fields, price: (estimate.suggested / 100).toFixed(2) });
            }}
          />
          <Text style={s.small}>
            Es una prueba con tu meta del {Number(fields.goal)} %. El empaque se añade al elegir el producto.
          </Text>
        </>
      )}
      <GhostButton
        label={
          options
            ? "Ocultar ajustes"
            : "Margen " + (fields.goal || "—") + " % · Descuento " + (fields.discount || "—") + " % · Ajustar"
        }
        onPress={() => configure(!options)}
      />
      {(options || !/^\d{1,2}$/.test(fields.goal) || !/^\d{1,2}$/.test(fields.discount)) && (
        <>
          <Text style={s.small}>
            Con un margen del 30 %, buscas ganar $3 de cada $10 que cobras. El descuento reduce lo que paga el
            cliente.
          </Text>
          <View style={{ flexDirection: row ? "row" : "column", gap: 12 }}>
            {input("goal", "Margen deseado (%)")}
            {input("discount", "Descuento (%)")}
          </View>
        </>
      )}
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
          {result ? (
            <FinancialSummary sale={result.sale} cost={costs.cost} goal={Number(fields.goal)} />
          ) : (
            <AmountRow label="Costo de producción" value={money(costs.cost)} />
          )}
          <Text style={s.text}>
            {plan.batches === 1 ? "1 tanda" : plan.batches + " tandas"} de {portions(recipe.portions)} ·{" "}
            {plan.spare
              ? plan.spare === 1
                ? "Sobra 1 porción"
                : "Sobran " + plan.spare + " porciones"
              : "Sin sobrantes"}
          </Text>

          {plan.spare > 0 && plan.batches > 1 && (
            <GhostButton
              label={"Comparar con " + (plan.batches - 1) * recipe.portions + " porciones · una tanda menos"}
              onPress={() => {
                remember(undefined);
                compare({ fields, net: result?.net });
                change({ ...fields, quantity: String((plan.batches - 1) * recipe.portions) });
              }}
            />
          )}
          {comparison && (
            <>
              {result && comparison.net !== undefined && (
                <Text style={s.label} accessibilityLiveRegion="polite">
                  {result.net === comparison.net
                    ? "El resultado es el mismo"
                    : "Te quedan " +
                      money(Math.abs(result.net - comparison.net)) +
                      (result.net > comparison.net ? " más" : " menos")}{" "}
                  que con {comparison.fields.quantity} porciones.
                </Text>
              )}
              <GhostButton
                label={"Volver a " + comparison.fields.quantity + " porciones"}
                onPress={() => {
                  change(comparison.fields);
                  compare(undefined);
                  remember(undefined);
                }}
              />
            </>
          )}
          {!result && !!fields.price && (
            <Text style={s.text}>
              Ingresa hasta $100,000.00 con dos decimales como máximo. El precio con descuento debe ser de al
              menos $0.01.
            </Text>
          )}
          <View style={{ gap: 8 }}>
            {result && Number(fields.discount) > 0 && (
              <>
                <AmountRow label="Cobro por porción" value={money(result.unit)} />
                <AmountRow label="Descuento total" value={money(result.lost)} />
              </>
            )}
            <AmountRow label="Precio mínimo por porción" value={money(estimate.minimum)} />
            {Number(fields.goal) > 0 && (
              <AmountRow
                label={"Precio para ganar el " + Number(fields.goal) + " %"}
                value={money(estimate.suggested)}
              />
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
              !!fields.price && (
                <GhostButton
                  label={"Probar " + money(estimate.suggested) + " por porción"}
                  onPress={() => {
                    compare(undefined);
                    remember(result?.list);
                    change({ ...fields, price: (estimate.suggested / 100).toFixed(2) });
                  }}
                />
              )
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
            label={details ? "Ocultar desglose" : "Ver costos de producción"}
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
          compare(undefined);
          change(defaultScenario(recipe.portions));
          show(false);
          remember(undefined);
        }}
      />
    </>
  );
}
