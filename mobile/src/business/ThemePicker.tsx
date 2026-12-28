import { useRef, useState } from "react";
import { Image, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand, typography } from "../brand";
import { s } from "../member/ui";
import { GhostButton } from "../member/finance/kit";
import { themes, type Catalog } from "./catalog";

import { Details } from "./Details";
import { CatalogField } from "./CatalogForm";
type Theme = Catalog["theme"];
const styles: Record<Theme, [string, string]> = {
  miel: ["#ffedcf", "#93401b"], bosque: ["#e6ecd9", "#24553e"],
  ebano: ["#251f20", "#f4cb85"], lino: ["#f4e8e5", "#764934"],
  brasa: ["#ffe1be", "#9a3418"], estudio: ["#eeebff", "#4634ac"],
  costa: ["#dceff5", "#1c4860"], tinta: ["#ffdded", "#822652"],
};
export function ThemeSample({ theme, photo }: { theme: Theme; photo?: string }) {
  const [backgroundColor, color] = styles[theme];
  return (
    <View style={{backgroundColor, height: 86, alignItems: "center", justifyContent: "center", padding: 5}}>
      {photo ? <Image source={{uri:photo}} resizeMode="contain" style={{width:"100%", height:60}} />
        : <Ionicons name="storefront-outline" size={42} color={color} />}
      <View style={{marginTop:4,height:6,width:38,borderRadius:5,backgroundColor:color}} />
    </View>
  );
}

export function ThemePicker({
  photo,
  theme,
  select,
  active,
  preview,
  busy,
}: {
  photo?: string;
  theme: Theme;
  select: (value: Theme) => void;
  active: boolean;
  preview: (saved: boolean) => void;
  busy: boolean;
}) {
  const description = themes.find((t) => t.id === theme)!;
  const scroll = useRef<ScrollView>(null);
  const [width, measure] = useState(0);
  const selectedPage = Math.floor(themes.findIndex((t) => t.id === theme) / 2);
  const [page, setPage] = useState(selectedPage);
  const pages = Math.ceil(themes.length / 2);
  const arrow = (direction: number) => {
    const next = page + direction;
    const disabled = busy || next < 0 || next >= pages;
    return (
      <Tap
        accessibilityRole="button"
        accessibilityLabel={direction < 0 ? "Plantillas anteriores" : "Más plantillas"}
        disabled={disabled}
        accessibilityState={{ disabled }}
        onPress={() => scroll.current?.scrollTo({ x: next * width, animated: true })}
        style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
      >
        <Ionicons
          name={direction < 0 ? "chevron-back" : "chevron-forward"}
          color={disabled ? brand.fieldLine : brand.forest}
          size={20}
        />
      </Tap>
    );
  };
  return (
    <>
      <View style={[s.row, { gap: 0 }]}>
        <Text style={[typography.label, { flex: 1 }]}>Plantillas</Text>
        {arrow(-1)}
        <Text style={s.small} accessibilityLiveRegion="polite">
          {page + 1} / {pages}
        </Text>
        {arrow(1)}
      </View>
      <View onLayout={(e) => measure(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView
            key={width}
            ref={scroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => scroll.current?.scrollTo({ x: page * width, animated: false })}
            onScroll={(e) =>
              setPage(Math.min(pages - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width))))
            }
            scrollEventThrottle={64}
          >
            {Array.from({ length: pages }, (_, i) => (
              <View key={i} style={{ width, flexDirection: "row", gap: 10 }}>
                {themes.slice(i * 2, i * 2 + 2).map((t) => {
                  const selected = t.id === theme;
                  return (
                    <Tap
                      key={t.id}
                      accessibilityRole="radio"
                      accessibilityLabel={t.name + " · " + t.use}
                      accessibilityState={{ checked: selected }}
                      disabled={busy}
                      onPress={() => select(t.id)}
                      style={{
                        flex: 1,
                        borderRadius: 16,
                        borderWidth: 2,
                        borderColor: selected ? brand.forest : brand.line,
                        backgroundColor: selected ? brand.forest : brand.surface,
                        overflow: "hidden",
                      }}
                    >
                      <ThemeSample theme={t.id} photo={photo} />
                      <View style={[s.row, { paddingHorizontal: 8, minHeight: 40, gap: 4 }]}>
                        <Text
                          style={[typography.label, { flex: 1, color: selected ? brand.surface : brand.ink }]}
                        >
                          {t.name}
                        </Text>
                        {selected && <Ionicons name="checkmark" size={16} color={brand.surface} />}
                      </View>
                    </Tap>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      <Text accessibilityLiveRegion="polite" style={s.text}>
        <Text style={s.label}>
          {page === selectedPage ? description.name : "Elegida · " + description.name}
        </Text>
        {page === selectedPage ? " · " + description.use : "\nToca una plantilla para cambiar el diseño."}
      </Text>
      <Details label="Explorar ejemplos">
        <Text style={s.small}>
          La vista en vivo muestra tu selección. Los ejemplos externos usan productos ficticios.
        </Text>
        <GhostButton
          disabled={busy}
          label={"Ver ejemplo de " + description.name}
          onPress={() => preview(false)}
        />
        {active && (
          <GhostButton disabled={busy} label="Probar con la versión guardada" onPress={() => preview(true)} />
        )}
      </Details>
    </>
  );
}

const swatches = [
  ["", "Plantilla"],
  ["#1E4D2B", "Verde"],
  ["#903D22", "Terracota"],
  ["#283C70", "Azul"],
  ["#79345F", "Ciruela"],
];
export function StoreColors({
  accent,
  select,
  busy,
}: {
  accent: string;
  select: (color: string) => void;
  busy: boolean;
}) {
  const chosen = swatches.find(([value]) => value === accent);
  const [custom, customize] = useState(!chosen);
  const invalid = !!accent && !/^#[a-f0-9]{6}$/i.test(accent);
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text style={s.label}>Botones y detalles</Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap" }}>
          {swatches.map(([color, label]) => (
            <Tap
              key={label}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: color === accent }}
              disabled={busy}
              onPress={() => {
                select(color);
                customize(false);
              }}
              style={{ height: 48, flex: 1, alignItems: "center", justifyContent: "center" }}
            >
              <View
                style={{
                  borderRadius: 24,
                  borderWidth: 2,
                  borderColor: color === accent ? brand.forest : "transparent",
                  padding: 3,
                }}
              >
                <View
                  style={{
                    backgroundColor: color || brand.paper,
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {!color ? (
                    <Ionicons name="color-palette-outline" color={brand.forest} size={21} />
                  ) : color === accent ? (
                    <Ionicons name="checkmark" color={brand.surface} size={19} />
                  ) : null}
                </View>
              </View>
            </Tap>
          ))}
        </View>
        <Text style={s.small} accessibilityLiveRegion="polite">
          {chosen
            ? accent
              ? "Color elegido · " + chosen[1]
              : "Se usará el color de la plantilla."
            : invalid
              ? "Completa los seis dígitos del color."
              : "Color de tu marca · " + accent}
        </Text>
      </View>
      <GhostButton
        label={custom ? "Cerrar color personalizado" : "Usar el color de mi marca"}
        onPress={() => customize(!custom)}
      />
      {(custom || invalid) && (
        <CatalogField
          label="Código de color"
          invalid={invalid}
          placeholder="#283C70"
          maxLength={7}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!busy}
          value={accent}
          onChangeText={(text) => {
            const hex = text.replace(/^#/, "").toUpperCase().slice(0, 6);
            select(hex ? "#" + hex : "");
          }}
          hint="Si el color es muy claro, la página oscurece los botones para que se lean bien."
        />
      )}
    </>
  );
}

const fonts = [
  ["auto", "Auto", typography.title.fontFamily],
  ["serif", "Clásica", "serif"],
  ["sans", "Moderna", "sans-serif"],
] as const;
type FontChoice = (typeof fonts)[number][0];
export function StoreFonts({
  selected,
  select,
  busy,
}: {
  selected: FontChoice;
  select: (key: FontChoice) => void;
  busy: boolean;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={typography.label}>Estilo de los títulos</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {fonts.map(([key, label, fontFamily]) => {
          const checked = selected === key;
          const color = checked ? brand.surface : brand.ink;
          return (
            <Tap
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={key === "auto" ? "Usar letra de la plantilla" : label}
              accessibilityState={{ checked }}
              disabled={busy}
              onPress={() => select(key)}
              style={{
                flex: 1,
                backgroundColor: checked ? brand.forest : brand.paper,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 10,
                gap: 4,
                borderRadius: 12,
              }}
            >
              {key === "auto" ? (
                <Ionicons name="color-wand-outline" size={25} color={color} />
              ) : (
                <Text accessible={false} style={{ fontSize: 23, color, fontFamily }}>
                  Aa
                </Text>
              )}
              <Text style={[typography.small, { color, fontWeight: "700", textAlign: "center" }]}>
                {label}
              </Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}
