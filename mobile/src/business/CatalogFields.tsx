import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Eyebrow, s } from "../member/ui";
import { Chips, Field, GhostButton } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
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
        <Field key={key} label={label}>
          <BusinessInput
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
        </Field>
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
export function Devices({ profile, change, images, busy, upload }: Brand & Media) {
  return (
    <>
      <Eyebrow>Portada y catálogo</Eyebrow>
      <Text style={s.small}>
        Si eliges una sola portada se usará en ambas pantallas. Sin portada se muestra la primera foto visible
        del catálogo.
      </Text>
      {(["mobile", "desktop"] as const).map((device) => {
        const mobile = device === "mobile";
        const key = mobile ? "mobileCover" : "cover";
        const id = profile[key];
        const title = mobile ? "Móvil" : "Computadora";
        return (
          <View key={device} style={{ gap: 10 }}>
            <Text style={s.label}>
              {title} · {mobile ? "4:3" : "16:9"}
            </Text>
            {id && images[id] && <Thumb value={images[id]} ratio={mobile ? 4 / 3 : 16 / 9} />}
            <GhostButton
              disabled={busy}
              label={(id ? "Cambiar" : "Elegir") + " portada para " + title.toLowerCase()}
              onPress={() => upload(key, (image) => change({ [key]: image }))}
            />
            {id && (
              <GhostButton
                label="Quitar portada"
                disabled={busy}
                onPress={() => change({ [key]: undefined })}
              />
            )}
            <Chips
              items={[
                { key: "auto", label: "Plantilla" },
                { key: "grid", label: "Tarjetas" },
                { key: "list", label: "Lista" },
              ]}
              selected={profile[device]}
              onPick={(value) => {
                if (!busy) change({ [device]: value as Layout });
              }}
            />
          </View>
        );
      })}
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
      <Field label="Precio web · USD">
        <BusinessInput
          value={line.price}
          editable={!busy}
          placeholder={money(item.price)}
          accessibilityLabel="Precio web"
          keyboardType="decimal-pad"
          onChangeText={(price) => change({ price })}
        />
      </Field>
      <Text style={s.small}>
        Déjalo vacío para usar {money(item.price)}. Solo afecta a nuevas solicitudes web.
      </Text>
      <Field label="Descripción pública">
        <BusinessInput
          value={line.description}
          editable={!busy}
          maxLength={280}
          multiline
          accessibilityLabel="Descripción pública"
          placeholder="Tamaño, materiales o presentación"
          onChangeText={(description) => change({ description })}
        />
      </Field>
      <Eyebrow>
        {line.hiddenPhoto
          ? "Sin foto en la web"
          : line.image
            ? "Foto exclusiva de la web"
            : item.pictured
              ? "Foto del producto"
              : "Sin foto"}
      </Eyebrow>
      {!line.hiddenPhoto &&
        (line.image
          ? images[line.image] && <Thumb value={images[line.image]} />
          : item.pictured && <Photo session={session} id={item.id} size={98} />)}
      <GhostButton label="Elegir foto para la web" disabled={busy} onPress={() => upload("photo", primary)} />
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
      {uri ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            justifyContent: wide ? "center" : "flex-start",
          }}
        >
          <Image
            source={{ uri }}
            accessibilityLabel={"Logotipo de " + name}
            resizeMode="contain"
            style={{
              width: wide ? "90%" : 56,
              height: wide ? 80 : 56,
              borderRadius: 10,
              backgroundColor:
                profile.logoBackground === "dark"
                  ? "#16211b"
                  : profile.logoBackground === "light"
                    ? "#fff"
                    : "transparent",
            }}
          />
          {!wide && <Text style={[s.title, { flex: 1 }]}>{name}</Text>}
        </View>
      ) : (
        <Text style={s.title}>{name}</Text>
      )}
      <Text style={s.small}>
        PNG transparente o JPEG de hasta 675 kB. Conservamos las proporciones del logo.
      </Text>
      <GhostButton disabled={busy} label={uri ? "Cambiar logotipo" : "Agregar logotipo"} onPress={choose} />
      {!!uri && (
        <>
          <Field label="Encabezado">
            <Chips
              items={[
                { key: "symbol", label: "Logo y nombre" },
                { key: "wide", label: "Solo logo" },
              ]}
              selected={profile.logoStyle ?? "symbol"}
              onPick={(key) => change({ logoStyle: key as Profile["logoStyle"] })}
            />
          </Field>
          <Field label="Fondo del logo">
            <Chips
              items={[
                { key: "plain", label: "Sin fondo" },
                { key: "light", label: "Blanco" },
                { key: "dark", label: "Oscuro" },
              ]}
              selected={profile.logoBackground ?? "plain"}
              onPick={(key) => change({ logoBackground: key as Profile["logoBackground"] })}
            />
          </Field>
          <GhostButton disabled={busy} label="Quitar logotipo" onPress={remove} />
        </>
      )}
    </>
  );
}
