import { firstProductStep } from "./guidance";
import type { ComponentProps } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import { radius, space } from "../brand";
import { Card, s } from "../member/ui";
import { PrimaryButton } from "../member/finance/kit";
import { palette } from "./panelIdentity";

type Props = {
  theme?: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  title: string;
  hint: string;
  label: string;
  press: () => void;
};

export function FirstAction({ theme, icon, title, hint, label, press }: Props) {
  const colors = palette(theme);
  return (
    <Card>
      <View style={s.row}>
        <View style={{ backgroundColor: colors.wash, padding: space.small, borderRadius: radius.card }}>
          <Ionicons accessible={false} name={icon} color={colors.color} size={26} />
        </View>
        <Text style={[s.title, { flex: 1 }]}>{title}</Text>
      </View>
      <Text style={s.text}>{hint}</Text>
      <PrimaryButton label={label} onPress={press} />
    </Card>
  );
}

export function FirstProductAction({
  data,
  prepare,
}: {
  data: Pick<import("./model").Workshop, "activity" | "recipes" | "stock" | "identity">;
  prepare: (kind: "recipe" | "product") => void;
}) {
  const step = firstProductStep(data.activity, data.stock.manualProducts, data.recipes.length);
  const needsRecipe = step === "recipe";
  return (
    <FirstAction
      theme={data.identity?.theme}
      icon={needsRecipe ? "book-outline" : "pricetag-outline"}
      title={needsRecipe ? "Empieza por la receta" : "¿Qué vas a vender?"}
      hint={
        needsRecipe
          ? "Anota lo que preparas y cuánto rinde. Con esa receta podrás vender porciones, cajas o la preparación completa."
          : step === "choose"
            ? "Puedes registrar el nombre y el precio para vender directamente o usar una receta para calcular el costo."
            : "Elige una receta y define cómo la vendes. Por ejemplo, una caja de seis brownies."
      }
      label={needsRecipe ? "Crear mi primera receta" : "Crear mi primer producto"}
      press={() => prepare(needsRecipe ? "recipe" : "product")}
    />
  );
}
