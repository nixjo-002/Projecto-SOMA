import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import { brand, space } from "../brand";
import Tap from "../components/Tap";
import { GhostButton } from "../member/finance/kit";
import { s } from "../member/ui";
import { preparationFormats } from "./guidance";
import { money, portions } from "./model";
import type { useCosts } from "./RecipeSimulator";

export function PreparationPicker({
  compound,
  yieldCount,
  selected,
  pick,
  costs,
}: {
  compound: boolean;
  yieldCount: number;
  selected: string;
  pick: (key: string) => void;
  costs: ReturnType<typeof useCosts>;
}) {
  const batch = costs.current?.data?.cost;
  const options = preparationFormats(yieldCount, batch);
  return (
    <View style={{ gap: space.small }}>
      <Text style={s.label}>¿Cómo vendes la tanda?</Text>
      <Text style={s.small}>
        {batch === undefined
          ? "Elige la cantidad que recibe el cliente por cada producto."
          : "Producir " +
            portions(yieldCount) +
            " cuesta " +
            money(batch) +
            ". Estos costos excluyen empaque y ganancia." +
            (compound ? " Incluyen los sobrantes. Si los guardas en inventario, su costo se reserva para otra preparación." : "")}
      </Text>
      {costs.current?.error && <GhostButton label="Reintentar cálculo" onPress={costs.retry} />}
      <View accessibilityRole="radiogroup">
        {options.map(({ key, title, detail, minimum }) => (
          <Tap
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected === key }}
            accessibilityLabel={[
              title,
              detail,
              minimum === undefined ? "" : "Costo mínimo por producto " + money(minimum),
            ].join(". ")}
            onPress={() => pick(key)}
            style={[
              s.row,
              { paddingVertical: space.small, minHeight: 48, borderBottomWidth: 1, borderColor: brand.line },
            ]}
          >
            <Ionicons
              name={selected === key ? "radio-button-on" : "radio-button-off"}
              color={selected === key ? brand.forest : brand.muted}
              size={22}
            />
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: space.tight,
              }}
            >
              <View style={{ flexGrow: 1, flexBasis: 140 }}>
                <Text style={s.label}>{title}</Text>
                <Text style={s.small}>{detail}</Text>
              </View>
              {minimum !== undefined && (
                <Text style={[s.label, { color: brand.forest }]}>{money(minimum)}</Text>
              )}
            </View>
          </Tap>
        ))}
      </View>
      {selected !== "custom" && <GhostButton label="Otra cantidad" onPress={() => pick("custom")} />}
    </View>
  );
}
