import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import { FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import { looks, originalPhoto, photoQuery, type PhotoEdit } from "./photoEdit";

function Adjustment({
  name,
  value,
  update,
  min = -50,
  max = 50,
  step = 5,
  suffix = "",
}: {
  name: string;
  value: number;
  update: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  function button(sign: number) {
    const off = sign < 0 ? value <= min : value >= max;
    return (
      <Tap
        accessibilityRole="button"
        accessibilityLabel={(sign < 0 ? "Reducir " : "Aumentar ") + name}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => update(Math.min(max, Math.max(min, value + step * sign)))}
        style={{
          width: 46,
          height: 46,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: brand.surface,
          borderRadius: 23,
          opacity: off ? 0.45 : 1,
        }}
      >
        <Ionicons name={sign < 0 ? "remove" : "add"} size={21} color={brand.forest} />
      </Tap>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text style={[typography.label, { flex: 1 }]}>{name}</Text>
      {button(-1)}
      <Text
        style={[typography.label, { minWidth: 53, textAlign: "center", fontVariant: ["tabular-nums"] }]}
        accessibilityLiveRegion="polite"
      >
        {value}
        {suffix}
      </Text>
      {button(1)}
    </View>
  );
}
export function PhotoEditor({
  base,
  existing,
  ratio,
  initial,
  apply,
  close,
}: {
  base: string;
  existing?: string;
  ratio: number;
  initial: PhotoEdit;
  apply: (next: PhotoEdit) => void;
  close: () => void;
}) {
  const [draft, set] = useState(initial);
  const [tab, choose] = useState<"looks" | "crop" | "tone">("looks");
  const [before, compare] = useState(false);
  const query = photoQuery(draft);
  const target = base + query;
  const [source, load] = useState(target);
  const [ready, loaded] = useState("");
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [large, enlarge] = useState(false);
  const initialUri = base + photoQuery(initial);
  const [originalReady, setOriginalReady] = useState(false);
  const current = source === target && (query ? ready === target : originalReady);
  const cached = (url: string) => (attempt === 0 && existing && url === initialUri ? existing : url);
  useEffect(() => {
    const timer = setTimeout(() => load(target), 240);
    return () => clearTimeout(timer);
  }, [target]);
  function change(delta: Partial<PhotoEdit>) {
    compare(false);
    fail("");
    set((prev) => ({ ...prev, ...delta }));
  }
  const preview = (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={large ? "Volver a los ajustes" : "Ampliar vista previa"}
      onPress={() => enlarge(!large)}
      style={{
        width: "100%",
        alignSelf: "center",
        aspectRatio: ratio,
        maxHeight: large ? undefined : 250,
        justifyContent: "center",
        backgroundColor: brand.line,
        borderRadius: 16,
        overflow: "hidden",
      }}
    >
      <Image
        key={"before" + attempt}
        source={{ uri: cached(base) }}
        resizeMode="contain"
        style={{ width: "100%", height: "100%" }}
        onLoad={() => {
          setOriginalReady(true);
        }}
        onError={() => {
          setOriginalReady(false);
          fail("No se pudo cargar la foto original.");
        }}
      />
      {source !== base && (
        <Image
          key={attempt}
          source={{ uri: cached(source) }}
          resizeMode="contain"
          style={{ position: "absolute", width: "100%", height: "100%", opacity: before ? 0 : 1 }}
          onLoad={() => loaded(source)}
          onError={() => fail("No se pudo preparar la imagen. Revisa la conexión.")}
        />
      )}
      {!before && !current && !error && (
        <ActivityIndicator
          color={brand.forest}
          style={{
            position: "absolute",
            alignSelf: "center",
            backgroundColor: brand.surface,
            padding: 10,
            borderRadius: 24,
          }}
        />
      )}
    </Tap>
  );
  if (large)
    return (
      <Sheet
        visible
        fullHeight
        title={before || !query ? "Original" : "Vista previa"}
        pageKey="largePhoto"
        onClose={() => enlarge(false)}
      >
        {preview}
        <GhostButton label="Volver a los ajustes" onPress={() => enlarge(false)} />
      </Sheet>
    );
  return (
    <Sheet
      visible
      fullHeight
      title="Mejorar foto"
      subtitle="Se conserva la foto original."
      onClose={close}
      pageKey="editPhoto"
    >
      {preview}
      <Segmented
        value={before || !query ? "before" : "after"}
        onChange={(value) => {
          if (value === "after" && !query) change({ auto: true });
          else compare(value === "before");
        }}
        options={[
          { value: "before", label: "Antes" },
          { value: "after", label: "Después" },
        ]}
      />
      <Segmented
        value={tab}
        onChange={choose}
        options={[
          { value: "looks", label: "Acabado" },
          { value: "crop", label: "Encuadre" },
          { value: "tone", label: "Ajustes" },
        ]}
      />
      {tab === "looks" ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {looks.map(({ label, ...values }) => {
              const active = Object.entries(values).every(([key, v]) => draft[key as keyof PhotoEdit] === v);
              return (
                <Tap
                  key={label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => change(values)}
                  style={{
                    flexBasis: "47%",
                    flexGrow: 1,
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 14,
                    backgroundColor: active ? brand.forest : brand.surface,
                  }}
                >
                  <Text style={[typography.label, { color: active ? brand.surface : brand.forest }]}>
                    {label}
                  </Text>
                </Tap>
              );
            })}
          </View>
          <Text style={typography.small}>
            Cada acabado adapta la luz y el contraste a la foto. Toca la imagen para ampliarla.
          </Text>
        </>
      ) : tab === "crop" ? (
        <>
          <Segmented
            value={draft.fit ? "fit" : "cover"}
            onChange={(v) => change({ fit: v === "fit", zoom: 100, x: 0, y: 0 })}
            options={[
              { value: "cover", label: "Rellenar" },
              { value: "fit", label: "Fondo suave" },
            ]}
          />
          <Adjustment
            name="Zoom"
            value={draft.zoom}
            min={100}
            max={250}
            suffix=" %"
            step={10}
            update={(zoom) => change({ zoom })}
          />
          {(!draft.fit || draft.zoom > 100) && (
            <>
              <Adjustment
                name="Horizontal"
                value={draft.x}
                min={-100}
                max={100}
                step={20}
                update={(x) => change({ x })}
              />
              <Adjustment
                name="Vertical"
                value={draft.y}
                min={-100}
                max={100}
                step={20}
                update={(y) => change({ y })}
              />
            </>
          )}
          <Text style={typography.small}>
            Aumenta el zoom para desplazar el recorte. Fondo suave muestra la foto completa al 100 %.
          </Text>
        </>
      ) : (
        <View style={{ gap: 6 }}>
          <Adjustment name="Luz" value={draft.light} update={(light) => change({ light })} />
          <Adjustment name="Color" value={draft.color} update={(color) => change({ color })} />
          <Adjustment name="Calidez" value={draft.warmth} update={(warmth) => change({ warmth })} />
          <Adjustment name="Detalle" value={draft.detail} min={0} update={(detail) => change({ detail })} />
        </View>
      )}
      {!!error && (
        <>
          <FormError text={error} />
          <GhostButton
            label="Reintentar"
            onPress={() => {
              fail("");
              retry(attempt + 1);
            }}
          />
        </>
      )}
      <PrimaryButton
        label={before ? "Ver resultado" : "Aplicar al anuncio"}
        disabled={!!error || !current || (!query && !photoQuery(initial))}
        onPress={() => (before ? compare(false) : apply(draft))}
      />
      <GhostButton
        label="Restaurar original"
        disabled={!query}
        onPress={() => {
          change(originalPhoto);
          load(base);
        }}
      />
    </Sheet>
  );
}
