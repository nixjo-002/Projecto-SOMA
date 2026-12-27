import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, space } from "../brand";
import Tap from "../components/Tap";
import { FormError } from "../member/finance/kit";
import { s } from "../member/ui";
import { cakeRoles } from "./cake";
import { batchChanges, type scaleCake } from "./cakeScale";
import { portions, type Recipe, type Offer } from "./model";
import { stockAmount } from "./purchaseReview";
import type { Line } from "./recipeDraft";

export function CakeScaleReview({
  from,
  plan,
  offers,
  recipes,
  toggle,
}: {
  from: number;
  plan: ReturnType<typeof scaleCake>;
  offers: ReadonlyMap<string, Offer>;
  recipes: Recipe[];
  toggle: (line: Line) => void;
}) {
  const changes = plan.error
    ? []
    : batchChanges(
        plan.rows.map((row) => row.line),
        plan.lines,
        recipes,
      );
  return (
    <View style={{ gap: space.small }}>
      <Text style={s.title}>
        De {from} a {plan.scale.people} personas
      </Text>
      <Text style={s.text}>Toca una fila para mantener su cantidad, por ejemplo, un letrero.</Text>
      {plan.rows.map(({ line, next, fixed, rounded }, i) => {
        const offer = "offer" in line ? offers.get(line.offer) : undefined;
        const name =
          "recipe" in line
            ? (line.role ? cakeRoles[line.role] + " · " : "") +
              (recipes.find((r) => r.id === line.recipe)?.name ?? "Preparación")
            : (offer?.name ?? "Insumo");
        const amount = (n: number) => (offer ? stockAmount(n, offer.unit) : portions(n));
        const change = fixed
          ? amount(line.quantity) + " · Cantidad fija"
          : amount(line.quantity) + " → " + amount(next.quantity) + (rounded ? " · Redondeado" : "");
        return (
          <Tap
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: fixed }}
            accessibilityLabel={"Mantener cantidad de " + name + ". " + change}
            onPress={() => toggle(line)}
            style={[
              s.row,
              { minHeight: 52, paddingVertical: space.small, borderBottomWidth: 1, borderColor: brand.line },
            ]}
          >
            <View style={{ flex: 1, gap: space.tight }}>
              <Text style={s.label}>{name}</Text>
              <Text style={s.text}>{change}</Text>
            </View>
            <Ionicons
              name={fixed ? "lock-closed" : "lock-open-outline"}
              size={21}
              color={fixed ? brand.forest : brand.muted}
            />
          </Tap>
        );
      })}
      {!!changes.length && (
        <View style={{ gap: space.small }} accessibilityLiveRegion="polite">
          <Text style={s.label}>Tandas para esta torta</Text>
          {changes.map((change) => (
            <View key={change.id} style={{ gap: space.tight }}>
              <Text style={s.label}>
                {change.name} · {change.from} → {change.to} {change.to === 1 ? "tanda" : "tandas"}
              </Text>
              <Text style={s.small}>
                Usas {portions(change.required)}
                {change.spare
                  ? (change.spare === 1 ? " y sobra " : " y sobran ") + portions(change.spare)
                  : " sin sobrantes"}
                .
              </Text>
            </View>
          ))}
          <Text style={s.small}>
            Esta vista suma los usos directos. La revisión final incluye las recetas que van dentro de otras.
          </Text>
        </View>
      )}
      {plan.rows.some((row) => row.rounded) && (
        <Text style={s.small}>
          Redondeamos cada cantidad hacia arriba a la siguiente porción, unidad, gramo o mililitro. Puedes
          corregirla en el siguiente paso.
        </Text>
      )}
      <Text style={s.small}>
        Revisa el molde, los tiempos y las instrucciones. Se conservan los de la receta anterior.
      </Text>
      {!!plan.error && <FormError text={plan.error} />}
    </View>
  );
}
