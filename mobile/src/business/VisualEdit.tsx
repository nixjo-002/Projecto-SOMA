import { LivePreview } from "./LivePreview";
import type { PreviewDevice } from "./CatalogPreview";
import { useState } from "react";
import { Text } from "react-native";
import type { Session } from "../api";
import { s } from "../member/ui";
import { Sheet, PrimaryButton, Field, Chips, FormError } from "../member/finance/kit";
import { CatalogForm, CatalogField } from "./CatalogForm";
import { Devices, LogoSettings, ProductFields } from "./CatalogFields";
import { emptyLine, logoSource, type Profile, type Line } from "./catalog";
import type { DraftTarget, PreviewInput } from "./draftShop";
import type { MediaTarget } from "./MediaLibrary";
import { numberField } from "./model";

type Patch = {
  profile: Profile;
  intro: string;
  logoChanged: boolean;
  lines: Record<string, Line>;
  include?: string;
};
const titles = {
  logo: "Logo del negocio",
  cover: "Portada",
  text: "Textos de portada",
  product: "Ficha del producto",
};
export function VisualEdit({
  device,
  setDevice,
  target,
  input,
  images,
  session,
  apply,
  close,
  upload,
  sampling,
}: {
  device: PreviewDevice;
  setDevice: (device: PreviewDevice) => void;
  target: DraftTarget;
  input: PreviewInput;
  images: Record<string, string>;
  session: Session;
  apply: (patch: Patch) => void;
  close: () => void;
  upload: (kind: MediaTarget["kind"], apply: MediaTarget["apply"], protectedIds: string[]) => void;
  sampling: boolean;
}) {
  const [profile, setProfile] = useState(input.draft.profile);
  const [intro, setIntro] = useState(input.intro);
  const [logoChanged, setLogoChanged] = useState(false);
  const logo = logoChanged
    ? logoSource(undefined, profile.logoId ? images[profile.logoId] : undefined)
    : input.logo;
  const [id, select] = useState(target.target === "product" ? target.id : "");
  const [lines, setLines] = useState(input.draft.lines);
  const item = input.products.find((p) => p.id === id);
  const line = lines[id] ?? emptyLine;
  const group = (v?: string) => v?.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
  const key = group(line.variantGroup);
  const variants = key
    ? input.products.filter((p) => input.ids.includes(p.id) && group(lines[p.id]?.variantGroup) === key)
    : [];
  const change = (patch: Partial<Profile>) => setProfile((prev) => ({ ...prev, ...patch }));
  const choose = (kind: MediaTarget["kind"], onPick: MediaTarget["apply"]) =>
    upload(
      kind,
      onPick,
      [
        profile.logoId,
        profile.cover,
        profile.mobileCover,
        ...input.ids.flatMap((k) => [lines[k]?.image, ...(lines[k]?.gallery ?? [])]),
      ].filter((v): v is string => !!v),
    );
  const [error, report] = useState("");
  function finish() {
    for (const product of [item, ...variants]) {
      if (!product) continue;
      const current = lines[product.id];
      if (!current?.price.trim()) continue;
      try {
        numberField(current.price, "Precio web de " + product.name, true);
      } catch (e) {
        select(product.id);
        report((e as Error).message);
        return;
      }
    }
    apply({ profile, intro, logoChanged, lines, include: sampling ? item?.id : undefined });
  }
  return (
    <Sheet
      visible
      fullHeight
      title={titles[target.target]}
      subtitle={item?.name ?? input.name}
      pinned={
        <LivePreview
          {...input}
          draft={{ profile, lines }}
          intro={intro}
          logo={logo}
          focus={id}
          session={session}
          images={images}
          sampling={sampling}
          device={device}
          setDevice={setDevice}
          live={target.target}
        />
      }
      onClose={close}
      footer={
        <>
          <FormError text={error} />
          <PrimaryButton
            label={sampling && item ? "Incluir producto en mi borrador" : "Aplicar al borrador"}
            onPress={finish}
          />
        </>
      }
    >
      {target.target === "logo" && (
        <LogoSettings
          profile={profile}
          name={profile.name.trim() || input.name}
          uri={logo}
          change={change}
          busy={false}
          choose={() =>
            choose("logo", (logoId) => {
              change({ logoId });
              setLogoChanged(true);
            })
          }
          remove={() => {
            change({ logoId: undefined });
            setLogoChanged(true);
          }}
        />
      )}
      {target.target === "cover" && (
        <Devices
          device={device}
          setDevice={setDevice}
          profile={profile}
          change={change}
          busy={false}
          images={images}
          upload={choose}
        />
      )}
      {target.target === "text" && (
        <CatalogForm>
          <CatalogField
            label="Nombre público"
            accessibilityLabel="Nombre público"
            placeholder={input.name}
            maxLength={90}
            value={profile.name}
            onChangeText={(name) => change({ name })}
          />

          <CatalogField
            label="Frase de portada"
            accessibilityLabel="Frase de portada"
            placeholder="Pedidos por encargo"
            maxLength={64}
            value={profile.tagline}
            onChangeText={(tagline) => change({ tagline })}
          />

          <CatalogField
            label="Presentación"
            accessibilityLabel="Presentación"
            placeholder="Horneamos cada mañana."
            multiline
            maxLength={180}
            value={intro}
            onChangeText={setIntro}
          />
        </CatalogForm>
      )}
      {item && (
        <>
          {variants.length > 1 && (
            <Field label="Elige la variante que quieres editar">
              <Chips
                items={variants.map((p) => ({ key: p.id, label: p.name }))}
                selected={id}
                onPick={(next) => {
                  select(next);
                  report("");
                }}
              />
            </Field>
          )}
          <ProductFields
            key={id}
            session={session}
            item={item}
            line={line}
            busy={false}
            images={images}
            upload={choose}
            change={(patch) => {
              report("");
              setLines((prev) => ({ ...prev, [id]: { ...(prev[id] ?? emptyLine), ...patch } }));
            }}
          />
        </>
      )}
      <Text style={s.small}>Los cambios son privados hasta que los confirmes en «Revisar página».</Text>
    </Sheet>
  );
}
