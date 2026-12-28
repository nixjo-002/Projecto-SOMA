import SomaDialog from "../components/SomaDialog";
import Ionicons from "@expo/vector-icons/Ionicons";
import { CatalogField } from "./CatalogForm";
import { useRef, useState } from "react";
import { Text, View } from "react-native";

import { brand, radius, typography } from "../brand";
import Tap from "../components/Tap";
import { Card, s, Eyebrow } from "../member/ui";
import { Chips, Segmented, Sheet, PrimaryButton, GhostButton } from "../member/finance/kit";
import type { Session } from "../api";
import type { PreviewInput, LogoPalette } from "./draftShop";
import type { PreviewDevice } from "./CatalogPreview";
import { LivePreview } from "./LivePreview";

import { themes, type Catalog } from "./catalog";
import { ThemeSample } from "./ThemePicker";
import { composeStore, proposal, suggestStyle } from "./storeProposal";

export function StoreAssistant({
  input,
  images,
  photo,
  close,
  apply,
  session,
}: {
  input: PreviewInput;
  images: Record<string, string>;
  session: Session;
  photo?: string;
  close: () => void;
  apply: (next: PreviewInput) => void;
}) {
  const ids = input.ids;
  const [device, setDevice] = useState<PreviewDevice>("mobile");
  const [palette, receive] = useState<LogoPalette>();
  const [theme, setTheme] = useState<Catalog["theme"]>();
  const [color, setColor] = useState<string>();
  const suggestion = suggestStyle(input);
  const [tab, setTab] = useState<"design" | "cover" | "text">("design");
  const [first, setFirst] = useState<string>();
  const [intro, setIntro] = useState<string>();
  const [tagline, setTagline] = useState<string>();
  const [featured, setFeatured] = useState<boolean>();
  const [showcase, showSection] = useState(false);
  const pending = useRef<Record<string, number>>({});
  const [scores, setScores] = useState<Record<string, number>>({});
  const { next, visible, ranking, hero, custom, canFeature, refs } = composeStore(
    proposal(input, theme ?? suggestion.theme, palette, color),
    { first, intro, tagline, featured: featured ?? false, scores, preserveOrder: true },
  );
  const showFeatured = canFeature && !!next.draft.profile.sections?.length;
  const productName = (id: string) => input.products.find((p) => p.id === id)?.name ?? "Producto";
  function score(key: string, value: number) {
    pending.current[key] = value;
    if (visible.every((id) => pending.current[input.draft.lines[id]?.image ?? id] !== undefined))
      setScores({ ...pending.current });
  }
  const colors = [
    ...new Set([
      ...(palette?.colors.length ? palette.colors : ["#963d24", "#305543", "#603563"]),
      input.accent,
      "",
    ]),
  ];
  const [leaving, setLeaving] = useState(false);
  const changed = [theme, color, first, intro, tagline, featured].some((v) => v !== undefined);
  return (
    <Sheet
      visible
      fullHeight
      title="Sugerencias de diseño"
      subtitle="Prueba los cambios antes de aplicarlos"
      pageKey={tab}
      onClose={() => (changed ? setLeaving(true) : close())}
      pinned={
        <LivePreview
          {...next}
          images={images}
          session={session}
          live={tab === "cover" && showcase ? "sections" : tab}
          onScore={visible.length > 1 ? score : undefined}
          sampling={false}
          device={device}
          setDevice={setDevice}
          onPalette={receive}
        />
      }
      footer={
        <PrimaryButton label="Aplicar al borrador" disabled={!ids.length} onPress={() => apply(next)} />
      }
    >
      <Segmented
        adaptive
        value={tab}
        onChange={(value) => {
          setTab(value);
          showSection(false);
        }}
        options={[
          { value: "design", label: "Estilo" },
          { value: "cover", label: "Portada" },
          { value: "text", label: "Textos" },
        ]}
      />
      {tab === "text" ? (
        <Card>
          <CatalogField
            label="Frase de portada"
            value={next.draft.profile.tagline}
            maxLength={64}
            onChangeText={setTagline}
          />
          <CatalogField
            label="Presentación"
            value={next.intro}
            multiline
            maxLength={180}
            onChangeText={setIntro}
          />
          <GhostButton
            label="Restaurar textos iniciales"
            onPress={() => {
              setIntro(undefined);
              setTagline(undefined);
            }}
          />
        </Card>
      ) : tab === "cover" ? (
        <>
          <Card>
            <Eyebrow>Foto de portada</Eyebrow>
            {custom ? (
              <Text style={s.small}>
                Conservamos tu portada personalizada. Puedes cambiarla en Diseño y portada.
              </Text>
            ) : visible.length ? (
              <>
                <Text style={s.small}>
                  La foto elegida aparece primero en el catálogo. Puedes cambiarla aquí.
                </Text>
                <Chips
                  selected={hero}
                  items={visible.map((id) => ({ key: id, label: productName(id) }))}
                  onPick={(id) => {
                    setFirst(id);
                    showSection(false);
                  }}
                />
                {visible.length > 1 &&
                  ranking.every((id) => scores[input.draft.lines[id]?.image ?? id] !== undefined) && (
                    <Text style={s.small}>Sugerencia por luz y detalle · {productName(ranking[0])}</Text>
                  )}
              </>
            ) : (
              <Text style={s.small}>
                Usamos la ilustración de la plantilla. Puedes añadir fotos en Productos y precios.
              </Text>
            )}
          </Card>
          {canFeature && (
            <Card>
              <Tap
                accessibilityRole="checkbox"
                accessibilityState={{ checked: showFeatured }}
                onPress={() => {
                  setFeatured(!showFeatured);
                  showSection(!showFeatured);
                }}
                style={[s.row, { minHeight: 48, gap: 10 }]}
              >
                <Ionicons
                  name={showFeatured ? "checkbox" : "square-outline"}
                  color={brand.forest}
                  size={24}
                />
                <Text style={[s.label, { flex: 1 }]}>Mostrar destacados</Text>
              </Tap>
              <Text style={s.small}>
                {showFeatured ? refs.map(productName).join(" · ") : "Añade una selección antes del catálogo."}
              </Text>
            </Card>
          )}
        </>
      ) : (
        <>
          <Card>
            <Eyebrow>{suggestion.label ? "Para " + suggestion.label : "Elige un estilo"}</Eyebrow>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {suggestion.options.map((id) => {
                const selected = id === next.theme;
                return (
                  <Tap
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setTheme(id)}
                    style={{
                      flex: 1,
                      borderWidth: 2,
                      borderColor: selected ? brand.forest : brand.line,
                      borderRadius: radius.field,
                      padding: 4,
                      gap: 6,
                      backgroundColor: selected ? brand.inactive : brand.surface,
                    }}
                  >
                    <ThemeSample theme={id} photo={photo} />
                    <Text
                      style={[
                        typography.caption,
                        { textAlign: "center", fontWeight: "700", color: brand.ink },
                      ]}
                    >
                      {themes.find((t) => t.id === id)?.name}
                    </Text>
                  </Tap>
                );
              })}
            </View>
            <Text style={s.small}>{themes.find((t) => t.id === next.theme)?.use}</Text>
          </Card>
          <Card>
            <Eyebrow>{palette?.colors.length ? "Colores de tu logo" : "Color de la página"}</Eyebrow>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {colors.map((hex) => {
                const selected = hex === next.accent;
                const label = hex ? (hex === input.accent ? "Tu color actual" : "Color " + hex) : "Plantilla";
                return (
                  <Tap
                    key={hex}
                    accessibilityLabel={label}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setColor(hex)}
                    style={{
                      minHeight: 48,
                      minWidth: 48,
                      padding: 4,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 2,
                      borderRadius: 24,
                      borderColor: selected ? brand.forest : brand.line,
                    }}
                  >
                    {hex ? (
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: hex,
                          borderWidth: 1,
                          borderColor: brand.line,
                        }}
                      />
                    ) : (
                      <Text style={[s.label, { paddingHorizontal: 8 }]}>{label}</Text>
                    )}
                  </Tap>
                );
              })}
            </View>
            <Text style={s.small}>
              {next.accent
                ? (next.accent === input.accent ? "Tu color actual. " : "") +
                  "El texto de los botones se ajusta al color elegido."
                : "Cada plantilla usa sus propios tonos."}
            </Text>
          </Card>
        </>
      )}
      <Text style={s.small}>Solo se actualizará el borrador privado.</Text>
      <SomaDialog
        spec={
          leaving
            ? {
                title: "¿Conservar los cambios?",
                message: "Puedes aplicar esta propuesta a tu borrador privado sin publicarla.",
                actions: [
                  { label: "Seguir editando", tone: "cancel" },
                  { label: "Aplicar al borrador", onPress: () => apply(next) },
                  { label: "Descartar propuesta", tone: "danger", onPress: close },
                ],
              }
            : null
        }
        onClose={() => setLeaving(false)}
      />
    </Sheet>
  );
}
