import { useState } from "react";
import { Image, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand, typography } from "../brand";
import { Eyebrow, s } from "../member/ui";
import { GhostButton, PrimaryButton } from "../member/finance/kit";
import { themes, type Catalog } from "./catalog";

type Theme = Catalog["theme"];
export const art: Record<Theme, number> = {
  miel: require("../../assets/catalog/miel.webp"),
  bosque: require("../../assets/catalog/bosque.webp"),
  ebano: require("../../assets/catalog/ebano.webp"),
  lino: require("../../assets/catalog/lino.webp"),
  brasa: require("../../assets/catalog/brasa.webp"),
  estudio: require("../../assets/catalog/estudio.webp"),
  costa: require("../../assets/catalog/costa.webp"),
  tinta: require("../../assets/catalog/tinta.webp"),
};

export function ThemePicker({
  theme,
  select,
  active,
  preview,
  busy,
}: {
  theme: Theme;
  select: (value: Theme) => void;
  active: boolean;
  preview: (saved: boolean) => void;
  busy: boolean;
}) {
  const description = themes.find((t) => t.id === theme)!;
  const [offset] = useState(() => ({
    x: Math.max(0, themes.findIndex((t) => t.id === theme) - 1) * 154,
    y: 0,
  }));
  return (
    <>
      <Eyebrow>Diseño de tu página</Eyebrow>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingVertical: 4 }}
        snapToInterval={154}
        decelerationRate="fast"
        contentOffset={offset}
      >
        {themes.map((t) => {
          const selected = t.id === theme;
          return (
            <Tap
              key={t.id}
              accessibilityRole="radio"
              accessibilityLabel={t.name + " · " + t.use}
              accessibilityState={{ checked: selected }}
              disabled={busy}
              onPress={() => select(t.id)}
              style={{ width: 142, gap: 6 }}
            >
              <View
                style={{
                  borderWidth: 2,
                  borderColor: selected ? brand.forest : brand.line,
                  borderRadius: 16,
                  overflow: "hidden",
                }}
              >
                <Image accessible={false} source={art[t.id]} style={{ width: 138, height: 226 }} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={typography.label}>{t.name}</Text>
                <Ionicons
                  name={selected ? "checkmark-circle" : "ellipse-outline"}
                  size={22}
                  color={selected ? brand.forest : brand.muted}
                />
              </View>
            </Tap>
          );
        })}
      </ScrollView>
      <Text accessibilityLiveRegion="polite" style={s.text}>
        {description.name} · {description.use}
      </Text>
      {active && (
        <PrimaryButton disabled={busy} label="Ver con la versión guardada" onPress={() => preview(true)} />
      )}
      <GhostButton
        disabled={busy}
        label={"Explorar ejemplo de " + description.name}
        onPress={() => preview(false)}
      />
      <Text style={s.small}>
        {active
          ? "La prueba usa tu catálogo guardado con esta plantilla. Para ver los cambios pendientes, usa Vista previa."
          : "Los ejemplos usan productos ficticios. Puedes probar el carrito sin activar tu catálogo."}
      </Text>
    </>
  );
}
