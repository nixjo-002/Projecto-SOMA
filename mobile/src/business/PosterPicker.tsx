import { Image, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand, typography } from "../brand";
import { Sheet } from "../member/finance/kit";

const choices = [
  {
    id: "general",
    name: "General",
    description: "La tarjeta original de tu tienda.",
    art: require("../../assets/posters/general.webp"),
  },
  {
    id: "food",
    name: "Gastronomía",
    description: "Foto protagonista y precio destacado.",
    art: require("../../assets/posters/food.webp"),
  },
  {
    id: "fashion",
    name: "Moda",
    description: "Retrato vertical y título en cursiva.",
    art: require("../../assets/posters/fashion.webp"),
  },
  {
    id: "craft",
    name: "Artesanías",
    description: "Marco en arco y detalles florales.",
    art: require("../../assets/posters/craft.webp"),
  },
  {
    id: "services",
    name: "Servicios",
    description: "Foto circular y título en negrita.",
    art: require("../../assets/posters/services.webp"),
  },
] as const;
export type PosterId = (typeof choices)[number]["id"];

export function PosterControls({
  value,
  edit,
  reverse,
  flip,
  disabled,
}: {
  value: PosterId;
  edit: () => void;
  reverse: boolean;
  flip: () => void;
  disabled: boolean;
}) {
  const current = choices.find((c) => c.id === value)!;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={"Cambiar plantilla, " + current.name}
        onPress={edit}
        disabled={disabled}
        style={{ flexDirection: "row", alignItems: "center", minHeight: 52, gap: 10, flex: 1 }}
      >
        <Image source={current.art} style={{ width: 46, height: 46, borderRadius: 9 }} />
        <View style={{ flex: 1 }}>
          <Text style={typography.small}>Plantilla</Text>
          <Text style={typography.label}>{current.name}</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={brand.forest} />
      </Tap>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={reverse ? "Restaurar posición" : "Invertir composición"}
        accessibilityState={{ selected: reverse }}
        onPress={flip}
        disabled={disabled}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          minHeight: 48,
          paddingHorizontal: 10,
          borderRadius: 14,
          backgroundColor: reverse ? brand.inactive : brand.surface,
        }}
      >
        <Ionicons name="swap-horizontal" size={20} color={brand.forest} />
        <Text style={{ ...typography.label, color: brand.forest }}>{reverse ? "Restaurar" : "Invertir"}</Text>
      </Tap>
    </View>
  );
}
export function PosterPicker({
  value,
  select,
  close,
}: {
  value: PosterId;
  select: (id: PosterId) => void;
  close: () => void;
}) {
  return (
    <Sheet
      visible
      fullHeight
      title="Plantillas"
      subtitle="Elige un diseño para esta publicación."
      pageKey="templates"
      onClose={close}
    >
      <View accessibilityRole="radiogroup">
        {choices.map((choice) => {
          const on = value === choice.id;
          return (
            <Tap
              key={choice.id}
              accessibilityRole="radio"
              accessibilityLabel={choice.name + ". " + choice.description}
              accessibilityState={{ checked: on }}
              onPress={() => select(choice.id)}
              style={{
                flexDirection: "row",
                gap: 12,
                alignItems: "center",
                paddingVertical: 12,
                borderBottomColor: brand.line,
                borderBottomWidth: 1,
              }}
            >
              <Image source={choice.art} style={{ width: 88, height: 88, borderRadius: 12 }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={typography.label}>{choice.name}</Text>
                <Text style={typography.small}>{choice.description}</Text>
              </View>
              <Ionicons
                name={on ? "checkmark-circle" : "ellipse-outline"}
                size={23}
                color={on ? brand.forest : brand.fieldLine}
              />
            </Tap>
          );
        })}
      </View>
    </Sheet>
  );
}
