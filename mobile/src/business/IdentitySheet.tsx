import { useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { useMovementDraft } from "../updateAccess";
import { Field, Sheet, PrimaryButton, GhostButton, FormError } from "../member/finance/kit";
import { Hero, s } from "../member/ui";
import { BusinessMark } from "./BusinessMark";
import { BusinessInput } from "./BusinessInput";
import { logoSource } from "./catalog";
import { pickImage } from "./pickImage";
import { identityPayload, palette, palettes, type PanelIdentity, type MarkChoice } from "./panelIdentity";
import type { Workshop } from "./model";
export function IdentitySheet({
  data,
  session,
  close,
  saved,
}: {
  data: Workshop;
  session: Session;
  close: () => void;
  saved: (value: PanelIdentity) => void;
}) {
  useMovementDraft(true);
  const { identity, shop, catalogMark } = data;
  const [name, rename] = useState(identity?.name ?? shop.name);
  const [theme, choose] = useState<string>(palette(identity?.theme).id);
  const [action, change] = useState<MarkChoice>("keep");
  const [upload, setUpload] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const lock = useRef(false);
  const colors = palette(theme);
  const uri =
    action === "remove"
      ? ""
      : action === "upload"
        ? logoSource(upload)
        : logoSource(undefined, action === "catalog" ? catalogMark?.logo : (identity?.logo ?? undefined));
  async function run(picking: boolean) {
    if (lock.current) return;
    Keyboard.dismiss();
    lock.current = true;
    setBusy(true);
    fail("");
    try {
      if (picking) {
        const file = await pickImage("logo");
        if (file) {
          setUpload(file);
          change("upload");
        }
        return;
      }
      const body = identityPayload(identity, name, theme, action, upload, catalogMark?.version);
      saved(await api<PanelIdentity>("business/identity", session, body));
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo guardar la identidad.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet visible fullHeight title="Identidad del negocio" onClose={close} busy={busy}>
      <Hero style={{ backgroundColor: colors.color }} dots={false}>
        <View style={s.row}>
          <BusinessMark name={name || shop.name} theme={theme} uri={uri} size={70} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.heroText}>Mi negocio</Text>
            <Text style={s.heroTitle}>{name.trim() || shop.name}</Text>
          </View>
        </View>
      </Hero>
      <Text style={s.small}>
        Así se verá en Inicio y en tu panel. Tu página pública y tus registros conservan sus datos.
      </Text>
      <Field label="Nombre en SOMA">
        <BusinessInput
          accessibilityLabel="Nombre en SOMA"
          maxLength={90}
          value={name}
          onChangeText={(v) => {
            rename(v);
            fail("");
          }}
          editable={!busy}
        />
      </Field>
      <View style={{ gap: 4 }}>
        <Text style={s.label}>Color del panel · {colors.name}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {palettes.map((p) => (
            <Tap
              key={p.id}
              accessibilityRole="radio"
              accessibilityLabel={p.name}
              accessibilityState={{ checked: theme === p.id }}
              disabled={busy}
              onPress={() => choose(p.id)}
              style={{
                width: 48,
                height: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 24,
                borderWidth: 2,
                borderColor: theme === p.id ? p.color : "transparent",
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: p.color,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {theme === p.id && <Ionicons name="checkmark" size={22} color="white" />}
              </View>
            </Tap>
          ))}
        </View>
      </View>
      <View style={{ gap: 5 }}>
        <Text style={s.label}>Logotipo</Text>
        <Text style={s.small}>PNG o JPEG de hasta 675 kB. Si prefieres, usa las iniciales del negocio.</Text>
        <GhostButton
          disabled={busy}
          label={uri ? "Cambiar logo" : "Elegir de la galería"}
          onPress={() => void run(true)}
        />
        {catalogMark && action !== "catalog" && (
          <GhostButton disabled={busy} label="Copiar logo del catálogo" onPress={() => change("catalog")} />
        )}
        {!!uri && (
          <Tap
            accessibilityRole="button"
            disabled={busy}
            onPress={() => change("remove")}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text style={[s.label, { color: brand.forest, textAlign: "center" }]}>Usar iniciales</Text>
          </Tap>
        )}
      </View>
      {!!error && <FormError text={error} />}
      <PrimaryButton label="Guardar identidad" busy={busy} onPress={() => void run(false)} />
    </Sheet>
  );
}
