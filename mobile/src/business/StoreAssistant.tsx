import { CatalogField } from "./CatalogForm";
import { useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, radius, typography } from "../brand";
import Tap from "../components/Tap";
import { Card, s, Eyebrow } from "../member/ui";
import { Chips, Segmented, Sheet, PrimaryButton, GhostButton } from "../member/finance/kit";
import type { Session } from "../api";
import type { PreviewInput, LogoPalette } from "./draftShop";
import type { PreviewDevice } from "./CatalogPreview";
import { LivePreview } from "./LivePreview";
import { money } from "./model";
import { logoSource, themes, toggleProduct, type Catalog } from "./catalog";
import { art } from "./ThemePicker";
import { composeStore, proposal, suggestStyle } from "./storeProposal";

export function StoreAssistant({
  input,
  images,
  choose,
  close,
  apply,
  session,
}: {
  input: PreviewInput;
  images: Record<string, string>;
  session: Session;
  choose: (apply: (id: string) => void, protectedIds: string[]) => void;
  close: () => void;
  apply: (next: PreviewInput) => void;
}) {
  const locked = input.ids.length > 0;
  const [ids, select] = useState(() =>
    locked
      ? input.ids
      : [...input.products]
          .sort((a, b) => Number(!!b.pictured) - Number(!!a.pictured))
          .slice(0, 5)
          .map((p) => p.id),
  );
  const [logoId, pick] = useState(input.draft.profile.logoId);
  const [design, preview] = useState(false);
  const [device, setDevice] = useState<PreviewDevice>("mobile");
  const [palette, receive] = useState<LogoPalette>();
  const [theme, setTheme] = useState<Catalog["theme"]>();
  const [color, setColor] = useState<string>();
  const logo =
    logoId && logoId !== input.draft.profile.logoId ? logoSource(undefined, images[logoId]) : input.logo;
  const source = {
    ...input,
    ids,
    logo,
    draft: { ...input.draft, profile: { ...input.draft.profile, logoId } },
  };
  const suggestion = suggestStyle(source);
  const [tab, setTab] = useState<"design" | "cover" | "text">("design");
  const [first, setFirst] = useState<string>();
  const [intro, setIntro] = useState<string>();
  const [tagline, setTagline] = useState<string>();
  const [featured, setFeatured] = useState<boolean>();
  const [showcase, showSection] = useState(false);
  const pending = useRef<Record<string, number>>({});
  const [scores, setScores] = useState<Record<string, number>>({});
  const { next, visible, ranking, hero, custom, canFeature, refs } = composeStore(
    proposal(source, theme ?? suggestion.theme, palette, color),
    { first, intro, tagline, featured: featured ?? !locked, scores, preserveOrder: locked },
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
  const back = () => (design ? preview(false) : close());
  return (
    <Sheet
      visible
      fullHeight
      title={design ? "Tu propuesta" : "Tu catálogo"}
      subtitle={
        (design ? "Paso 2 de 2" : "Paso 1 de 2") + " · " + (input.draft.profile.name.trim() || input.name)
      }
      pageKey={design ? tab : "start"}
      onClose={close}
      pinned={
        design ? (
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
        ) : undefined
      }
      footer={
        <View>
          <PrimaryButton
            label={design ? "Aplicar al borrador" : "Ver mi propuesta"}
            disabled={!ids.length}
            onPress={() => (design ? apply(next) : preview(true))}
          />
          {design && <GhostButton label="Volver a mi selección" onPress={back} />}
        </View>
      }
    >
      {!design ? (
        <>
          <Card>
            <Tap
              accessibilityRole="button"
              onPress={() =>
                choose(
                  (id) => {
                    pick(id);
                    receive(undefined);
                    setColor(undefined);
                  },
                  logoId ? [logoId] : [],
                )
              }
              style={[s.row, { gap: 12 }]}
            >
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 16,
                  backgroundColor: brand.paper,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {logo ? (
                  <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 52, height: 52 }} />
                ) : (
                  <Ionicons name="image-outline" size={26} color={brand.forest} />
                )}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.label}>{logo ? "Cambiar logo" : "Añadir logo"}</Text>
                <Text style={s.small}>
                  {logo
                    ? "Usaremos sus colores para tu página."
                    : "Opcional. Sin logo usaremos el nombre del negocio."}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={brand.muted} />
            </Tap>
          </Card>
          <Card>
            <Eyebrow>{locked ? "Tu catálogo" : "Elige qué mostrar"}</Eyebrow>
            <Text style={typography.title}>
              {ids.length === 1 ? "1 producto" : ids.length + " productos"}
            </Text>
            <Text style={s.small}>
              {locked
                ? "Conservamos tu selección y los precios de tu página. Puedes editarlos en Productos y precios."
                : "Marcamos hasta cinco para empezar. Puedes elegir de 1 a 30."}
            </Text>
            {input.products
              .filter((p) => !locked || ids.includes(p.id))
              .map((p) => {
                const checked = ids.includes(p.id);
                const disabled = locked || (!checked && ids.length >= 30);
                const price = input.draft.lines[p.id]?.price.trim();
                return (
                  <Tap
                    key={p.id}
                    disabled={disabled}
                    accessibilityRole={locked ? "text" : "checkbox"}
                    accessibilityState={{ checked, disabled }}
                    onPress={() => {
                      select(toggleProduct(input.products, ids, p));
                      setTheme(undefined);
                      setFirst(undefined);
                    }}
                    style={[
                      s.row,
                      {
                        gap: 10,
                        minHeight: 52,
                        borderTopWidth: 1,
                        borderColor: brand.line,
                        opacity: disabled && !locked ? 0.5 : 1,
                      },
                    ]}
                  >
                    {!locked && (
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        color={checked ? brand.forest : brand.fieldLine}
                        size={23}
                      />
                    )}
                    <Text style={[s.label, { flex: 1 }]}>{p.name}</Text>
                    <Text style={s.small}>{price ? "$" + price : money(p.price)}</Text>
                  </Tap>
                );
              })}
          </Card>
        </>
      ) : (
        <>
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
                    {showFeatured
                      ? refs.map(productName).join(" · ")
                      : "Añade una selección antes del catálogo."}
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
                        <Image
                          source={art[id]}
                          style={{ width: "100%", height: 72, borderRadius: 9 }}
                          resizeMode="cover"
                        />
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
                    const label = hex
                      ? hex === input.accent
                        ? "Tu color actual"
                        : "Color " + hex
                      : "Plantilla";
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
          <Text style={s.small}>
            Solo se actualizará el borrador. Podrás revisar la página antes de{" "}
            {locked ? "guardar los cambios." : "activarla."}
          </Text>
        </>
      )}
    </Sheet>
  );
}
