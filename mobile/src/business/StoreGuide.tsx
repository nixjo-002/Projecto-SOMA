import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, Text, View } from "react-native";
import Tap from "../components/Tap";
import { brand, radius, typography } from "../brand";
import { Card, s, Eyebrow } from "../member/ui";
import { GhostButton, PrimaryButton } from "../member/finance/kit";
import { type Catalog, themes } from "./catalog";
import { art } from "./ThemePicker";
import { palette } from "./panelIdentity";
import { Details } from "./Details";

export const titles = {
  products: "Productos y precios",
  design: "Diseño y portada",
  brand: "Marca y contacto",
  review: "Revisar página",
  sections: "Secciones",
  campaign: "Promociones",
  days: "Fechas sin entrega",
};
export type Step = keyof typeof titles;
export const steps: Step[] = ["products", "design", "brand", "review"];

export function StoreGuide({
  name,
  theme,
  color,
  count,
  active,
  dirty,
  show,
  preview,
  assistant,
  library,
  contact,
  busy,
}: {
  name: string;
  theme: Catalog["theme"];
  color?: string;
  count: number;
  active?: boolean;
  dirty: boolean;
  show: (step: Step) => void;
  preview: () => void;
  assistant?: () => void;
  library: () => void;
  contact: string;
  busy: boolean;
}) {
  const colors = palette(color);
  const template = themes.find((t) => t.id === theme)?.name;
  const hints = [
    count ? count + " de 30 elegidos" : "Elige qué quieres vender",
    "Plantilla " + template,
    contact || "Añade tu logo y datos públicos",
    active ? "Comprueba los cambios" : "Comprueba los datos antes de activar",
  ];
  return (
    <>
      <View style={{ backgroundColor: colors.deep, borderRadius: radius.hero, padding: 18, gap: 14 }}>
        <View style={[s.row, { gap: 14 }]}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ color: colors.wash, fontWeight: "700" }}>
              {active ? "Activa en local" : active === false ? "En pausa" : "Sin activar"}
            </Text>
            <Text style={[typography.heading, { color: brand.surface }]}>{name}</Text>
            <Text style={[s.small, { color: brand.surface }]}>
              {dirty
                ? "Cambios sin guardar. Revisa tu página antes de salir."
                : active
                  ? "Puedes probar cambios antes de compartirlos."
                  : "Solo tú ves la vista previa."}
            </Text>
          </View>
          <Image
            source={art[theme]}
            accessibilityLabel={"Ejemplo de la plantilla " + template}
            style={{ width: 80, height: 128, borderRadius: 12 }}
          />
        </View>
        <Tap
          accessibilityRole="button"
          disabled={busy}
          onPress={count ? preview : (assistant ?? (() => show("products")))}
          style={[
            s.row,
            {
              justifyContent: "center",
              gap: 8,
              backgroundColor: colors.wash,
              borderRadius: radius.action,
              minHeight: 48,
              padding: 10,
            },
          ]}
        >
          <Ionicons name={count ? "create-outline" : "basket-outline"} color={colors.deep} size={21} />
          <Text style={[s.label, { color: colors.deep, flexShrink: 1 }]}>
            {count ? "Editar sobre mi página" : assistant ? "Crear mi página" : "Empezar con mis productos"}
          </Text>
        </Tap>
      </View>
      <Card>
        <Eyebrow>{active ? "Editar mi página" : "Prepara tu página en 4 pasos"}</Eyebrow>
        {!!count && assistant && (
          <GhostButton label="Probar un diseño para mi marca" disabled={busy} onPress={assistant} />
        )}
        {steps.map((step, i) => (
          <Tap
            key={step}
            disabled={busy}
            accessibilityRole="button"
            onPress={() => show(step)}
            style={[
              s.row,
              {
                gap: 12,
                minHeight: 58,
                borderTopWidth: i ? 1 : 0,
                borderColor: brand.line,
                paddingVertical: 8,
              },
            ]}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: colors.wash,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={[s.label, { color: colors.deep }]}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.label}>{titles[step]}</Text>
              <Text style={s.small}>{hints[i]}</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.color} />
          </Tap>
        ))}
        {dirty && (
          <PrimaryButton label="Revisar para guardar" disabled={busy} onPress={() => show("review")} />
        )}
      </Card>
      <Card>
        <GhostButton label="Biblioteca de fotos y logos" disabled={busy} onPress={library} />
        <Details label="Más opciones">
          <GhostButton label="Organizar secciones" disabled={busy} onPress={() => show("sections")} />
          <GhostButton label="Crear o editar promociones" disabled={busy} onPress={() => show("campaign")} />
          <GhostButton label="Gestionar fechas sin entrega" disabled={busy} onPress={() => show("days")} />
        </Details>
      </Card>
    </>
  );
}
