import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Eyebrow, s } from "../member/ui";
import { Field, GhostButton, Segmented } from "../member/finance/kit";
import { CatalogForm, CatalogField } from "./CatalogForm";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand, radius, space, typography } from "../brand";
import { Photo } from "./Photo";
import type { Session } from "../api";
import type { Layout, Profile, Line } from "./catalog";
import { money, type Product } from "./model";

type Upload = (kind: "cover" | "mobileCover" | "photo", apply: (id: string) => void) => void;
type Media = { busy: boolean; images: Record<string, string>; upload: Upload };
type Brand = { profile: Profile; change: (patch: Partial<Profile>) => void };
export function PublicInfo({ profile, change, busy, name }: { busy: boolean; name: string } & Brand) {
  return (
    <>
      {(
        [
          ["name", "Nombre público", 90, name],
          ["whatsapp", "WhatsApp con código de país", 15, "Ej. 593 99 000 0000"],
          ["instagram", "Usuario de Instagram", 30, "Sin @"],
          ["location", "Zona de atención", 120, "Ciudad o sector"],
          ["hours", "Horario", 140, "Lunes a sábado de 9 a 18 h"],
          ["tagline", "Frase de portada", 64, "Hecho a mano en Cuenca"],
          ["story", "Nuestra historia", 500, "¿Cómo empezó tu negocio?"],
        ] as const
      ).map(([key, label, max, hint]) => (
        <CatalogField
          key={key}
          label={label}
          accessibilityLabel={label}
          placeholder={hint}
          value={profile[key]}
          editable={!busy}
          multiline={key === "story"}
          maxLength={key === "whatsapp" ? 32 : max}
          keyboardType={key === "whatsapp" ? "phone-pad" : "default"}
          autoCapitalize={key === "instagram" ? "none" : "sentences"}
          onChangeText={(v) =>
            change({
              [key]:
                key === "whatsapp" ? v.replace(/\D/g, "") : key === "instagram" ? v.replace(/^@/, "") : v,
            })
          }
        />
      ))}
    </>
  );
}
export function Thumb({ value, ratio = 1 }: { value: string; ratio?: number }) {
  return (
    <Image
      accessibilityLabel="Vista previa de la foto web"
      style={{ width: ratio === 1 ? 98 : "100%", aspectRatio: ratio, borderRadius: 16 }}
      source={{ uri: "data:image/webp;base64," + value }}
    />
  );
}
export function Devices({
  profile,
  change,
  images,
  busy,
  upload,
  initialDevice = "mobile",
}: Brand & Media & { initialDevice?: "mobile" | "desktop" }) {
  const [device, setDevice] = useState<"mobile" | "desktop">(initialDevice);
  const mobile = device === "mobile";
  const key = mobile ? "mobileCover" : "cover";
  const id = profile[key];
  const visible = id || profile[mobile ? "cover" : "mobileCover"];
  const title = mobile ? "móvil" : "computadora";
  const label = (visible ? "Cambiar" : "Elegir") + " portada para " + title;
  return (
    <>
      <Segmented
        value={device}
        onChange={setDevice}
        options={[
          { value: "mobile", label: "Móvil" },
          { value: "desktop", label: "Computadora" },
        ]}
      />
      <Tap
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={busy}
        onPress={() => upload(key, (image) => change({ [key]: image }))}
        style={{
          borderRadius: radius.card,
          overflow: "hidden",
          backgroundColor: brand.surface,
          borderWidth: 1,
          borderColor: brand.line,
        }}
      >
        {visible && images[visible] ? (
          <Image
            accessible={false}
            source={{ uri: "data:image/webp;base64," + images[visible] }}
            style={{ width: "100%", aspectRatio: mobile ? 4 / 3 : 16 / 9 }}
          />
        ) : (
          <View
            style={{
              backgroundColor: brand.goldWash,
              alignItems: "center",
              justifyContent: "center",
              minHeight: 100,
              gap: 8,
            }}
          >
            <Ionicons name="images-outline" color={brand.forestDeep} size={32} />
            <Text style={typography.small}>{mobile ? "Horizontal · 4:3" : "Panorámica · 16:9"}</Text>
          </View>
        )}
        <View style={[s.row, { padding: space.medium, minHeight: 52 }]}>
          <Text style={[typography.label, { color: brand.forest, flex: 1 }]}>
            {visible ? "Cambiar portada" : "Elegir portada"}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={brand.forest} />
        </View>
      </Tap>
      <Text style={s.small}>
        {!visible
          ? "Sin portada, se mostrará la primera foto disponible de tus productos."
          : profile.cover && profile.mobileCover
            ? "Estás ajustando solo la portada de " + title + "."
            : "Esta foto se muestra en ambas pantallas. Puedes elegir una distinta para cada una."}
      </Text>
      {id && (
        <GhostButton
          label={"Quitar portada de " + title}
          disabled={busy}
          onPress={() => change({ [key]: undefined })}
        />
      )}
      <Field label={"Productos en " + title}>
        <Segmented
          value={profile[device]}
          options={[
            { value: "auto", label: "Auto" },
            { value: "grid", label: "Tarjetas" },
            { value: "list", label: "Lista" },
          ]}
          onChange={(value: Layout) => {
            if (!busy) change({ [device]: value });
          }}
        />
      </Field>
    </>
  );
}
export function ProductFields({
  session,
  item,
  line,
  change,
  images,
  busy,
  upload,
}: { session: Session; item: Product; line: Line; change: (patch: Partial<Line>) => void } & Media) {
  const gallery = line.gallery ?? [];
  const [duplicate, warn] = useState(false);
  const primary = (image: string) =>
    change({ image, hiddenPhoto: false, gallery: gallery.filter((id) => id !== image) });
  return (
    <>
      <CatalogForm>
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Elegir foto para la web"
          disabled={busy}
          onPress={() => upload("photo", primary)}
          style={{
            flexDirection: "row",
            gap: space.medium,
            alignItems: "center",
            paddingBottom: space.page,
            borderBottomWidth: 1,
            borderColor: brand.line,
          }}
        >
          {!line.hiddenPhoto && line.image && images[line.image] ? (
            <Image
              source={{ uri: "data:image/webp;base64," + images[line.image] }}
              style={{ width: 60, height: 60, borderRadius: radius.field }}
            />
          ) : !line.hiddenPhoto && !line.image && item.pictured ? (
            <Photo
              session={session}
              id={item.id}
              size={60}
              fallback={<Ionicons name="image-outline" size={32} color={brand.muted} />}
            />
          ) : (
            <View
              style={{
                width: 60,
                height: 60,
                borderRadius: radius.field,
                backgroundColor: brand.goldWash,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Ionicons name="camera-outline" size={27} color={brand.forestDeep} />
            </View>
          )}
          <View style={{ flex: 1, gap: space.tight }}>
            <Text style={typography.label}>
              {!line.hiddenPhoto && (line.image || item.pictured) ? "Cambiar foto" : "Añadir foto"}
            </Text>
            <Text style={typography.small}>
              {line.hiddenPhoto
                ? "Oculta en la página"
                : line.image
                  ? "Solo para la web"
                  : item.pictured
                    ? "Foto original"
                    : "Desde tu biblioteca"}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={brand.muted} />
        </Tap>
        <CatalogField
          amount
          label="Precio web"
          hint={"Si lo dejas vacío, se usará " + money(item.price) + "."}
          value={line.price}
          editable={!busy}
          placeholder={(item.price / 100).toFixed(2)}
          keyboardType="decimal-pad"
          onChangeText={(price) => change({ price })}
        />
        <CatalogField
          label="Descripción pública"
          value={line.description}
          editable={!busy}
          maxLength={280}
          multiline
          placeholder="Tamaño, materiales o presentación"
          onChangeText={(description) => change({ description })}
        />
      </CatalogForm>
      {!line.hiddenPhoto && (item.pictured || line.image) && (
        <GhostButton
          label="Mostrar sin foto"
          disabled={busy}
          onPress={() => change({ image: undefined, gallery: [], hiddenPhoto: true })}
        />
      )}
      {(line.hiddenPhoto || line.image) && item.pictured && (
        <GhostButton
          label="Usar foto original"
          disabled={busy}
          onPress={() => change({ hiddenPhoto: false, image: undefined })}
        />
      )}
      {!line.hiddenPhoto && (item.pictured || line.image) && (
        <>
          <Eyebrow>Galería · {gallery.length} de 4</Eyebrow>
          <Text style={s.small}>
            Muestra el producto por dentro, su tamaño o el empaque. Estas fotos aparecen al abrir la ficha.
          </Text>
          {gallery.map((id, index) => (
            <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              {images[id] && <Thumb value={images[id]} />}
              <View style={{ flex: 1 }}>
                {index > 0 && (
                  <GhostButton
                    label="Mover al inicio"
                    disabled={busy}
                    onPress={() => change({ gallery: [id, ...gallery.filter((x) => x !== id)] })}
                  />
                )}
                <GhostButton
                  label={"Quitar foto " + (index + 1)}
                  disabled={busy}
                  onPress={() => change({ gallery: gallery.filter((x) => x !== id) })}
                />
              </View>
            </View>
          ))}
          {duplicate && (
            <Text accessibilityLiveRegion="polite" style={s.small}>
              Esta foto ya está en la ficha. Elige otra vista.
            </Text>
          )}
          {gallery.length < 4 && (
            <GhostButton
              label="Añadir otra vista"
              disabled={busy}
              onPress={() => {
                warn(false);
                upload("photo", (id) => {
                  if (id === line.image || gallery.includes(id)) warn(true);
                  else change({ gallery: [...gallery, id] });
                });
              }}
            />
          )}
        </>
      )}
    </>
  );
}

export function LogoSettings({
  profile,
  change,
  name,
  uri,
  busy,
  choose,
  remove,
}: Brand & { name: string; uri: string; busy: boolean; choose: () => void; remove: () => void }) {
  const wide = profile.logoStyle === "wide";
  return (
    <>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={uri ? "Cambiar logotipo" : "Agregar logotipo"}
        disabled={busy}
        onPress={choose}
        style={{ overflow: "hidden", borderRadius: radius.card, borderWidth: 1, borderColor: brand.line }}
      >
        <View
          style={{
            padding: space.page,
            flexDirection: "row",
            alignItems: "center",
            gap: space.medium,
            justifyContent: wide ? "center" : "flex-start",
            backgroundColor: brand.paper,
          }}
        >
          {uri ? (
            <Image
              source={{ uri }}
              accessibilityLabel={"Logotipo de " + name}
              resizeMode="contain"
              style={{
                width: wide ? "96%" : 56,
                height: wide ? 80 : 56,
                borderRadius: 10,
                backgroundColor:
                  profile.logoBackground === "dark"
                    ? "#16211b"
                    : profile.logoBackground === "light"
                      ? brand.surface
                      : "transparent",
              }}
            />
          ) : (
            <View
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 26,
                backgroundColor: brand.goldWash,
              }}
            >
              <Ionicons name="image-outline" size={24} color={brand.forestDeep} />
            </View>
          )}
          {(!wide || !uri) && <Text style={[s.title, { flex: 1 }]}>{name}</Text>}
        </View>
        <View style={[s.row, { padding: space.medium, backgroundColor: brand.surface, minHeight: 52 }]}>
          <Text style={[typography.label, { flex: 1, color: brand.forest }]}>
            {uri ? "Cambiar logotipo" : "Agregar logotipo"}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={brand.forest} />
        </View>
      </Tap>
      <Text style={s.small}>PNG o JPEG de hasta 675 kB. El logo mantiene sus proporciones.</Text>
      {!!uri && (
        <>
          <Field label="Encabezado">
            <Segmented
              options={[
                { value: "symbol", label: "Con nombre" },
                { value: "wide", label: "Solo logo" },
              ]}
              value={profile.logoStyle ?? "symbol"}
              onChange={(key) => change({ logoStyle: key as Profile["logoStyle"] })}
            />
          </Field>
          <Field label="Fondo del logo">
            <View style={{ flexDirection: "row", gap: 6 }}>
              {(
                [
                  ["plain", "Ninguno", brand.paper],
                  ["light", "Blanco", brand.surface],
                  ["dark", "Oscuro", "#16211b"],
                ] as const
              ).map(([value, label, backgroundColor]) => {
                const selected = (profile.logoBackground ?? "plain") === value;
                return (
                  <Tap
                    key={value}
                    disabled={busy}
                    onPress={() => change({ logoBackground: value })}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={value === "plain" ? "Sin fondo" : label}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      gap: 6,
                      paddingVertical: 8,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: radius.field,
                      borderWidth: 2,
                      borderColor: selected ? brand.forest : brand.line,
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: brand.line,
                        backgroundColor,
                      }}
                    >
                      {selected && (
                        <Ionicons
                          name="checkmark"
                          size={17}
                          color={value === "dark" ? brand.surface : brand.forest}
                        />
                      )}
                    </View>
                    <Text
                      style={[typography.small, { fontWeight: "700", textAlign: "center", color: brand.ink }]}
                    >
                      {label}
                    </Text>
                  </Tap>
                );
              })}
            </View>
          </Field>
          <GhostButton disabled={busy} label="Quitar logotipo" onPress={remove} />
        </>
      )}
    </>
  );
}
