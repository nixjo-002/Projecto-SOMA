import { Text } from "react-native";
import type { Session } from "../api";
import { GhostButton } from "../member/finance/kit";
import { Card, Eyebrow, s } from "../member/ui";
import { money, numberField, type Recipe } from "./model";
import { useCosts } from "./RecipeSimulator";
import { presentation, simulate } from "./simulation";

export function ProductEstimate({
  recipe,
  session,
  portions,
  packaging,
  price,
  suggest,
}: {
  recipe: Recipe;
  session: Session;
  portions: string;
  packaging: string;
  price: string;
  suggest?: (v: string) => void;
}) {
  const plan = presentation(recipe.portions, portions);
  const { current, retry } = useCosts(session, recipe, plan?.batches ?? 0);
  if (!plan) return null;
  if (current?.error) return <GhostButton label="Volver a calcular el costo" onPress={retry} />;
  if (!current?.data) return <Text style={s.small}>Calculando el costo de producción…</Text>;
  let pack;
  try {
    pack = numberField(packaging, "Empaque", true, 0);
  } catch {
    return <Text style={s.small}>Completa el costo de empaque. Usa 0 si no lo necesitas.</Text>;
  }
  const cost = current.data.cost + pack * plan.units;
  const estimate = simulate(cost, plan.units, { price, goal: "30", discount: "0" });
  const sale = estimate?.result;
  return (
    <Card>
      <Eyebrow>Si vendes toda la producción en este formato</Eyebrow>
      <Text style={s.label}>
        {plan.batches === 1 ? "Una tanda" : plan.batches + " tandas"} ·{" "}
        {plan.units === 1 ? "1 producto" : plan.units + " productos"} de {portions}{" "}
        {Number(portions) === 1 ? "porción" : "porciones"}
      </Text>
      {!!plan.spare && (
        <Text style={s.small}>Quedan {plan.spare} porciones sin vender. Su costo ya está incluido.</Text>
      )}
      <Text style={s.text}>
        Preparación {money(current.data.cost)} · Empaques {money(pack * plan.units)}
      </Text>
      {sale && (
        <>
          <Text style={s.title}>
            {sale.net < 0 ? "Pérdida" : "Ganancia"} · {money(Math.abs(sale.net))}
          </Text>
          <Text style={s.text}>
            Venta {money(sale.sale)} · Costo {money(cost)}
          </Text>
        </>
      )}
      {estimate && (
        <Text style={s.small}>
          Para cubrir el costo, cobra al menos {money(estimate.minimum)} por producto.
        </Text>
      )}
      {suggest && estimate && estimate.suggested <= 10000000 && sale?.list !== estimate.suggested && (
        <GhostButton
          label={"Probar " + money(estimate.suggested) + " · margen del 30 %"}
          onPress={() => suggest((estimate.suggested / 100).toFixed(2))}
        />
      )}
    </Card>
  );
}
