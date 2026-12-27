import Tap from "../components/Tap";
import { brand } from "../brand";
import { PublicationStudio } from "./PublicationStudio";
import { CatalogShare } from "./CatalogShare";
import { CatalogStats } from "./CatalogStats";
import { CampaignEditor } from "./CampaignEditor";
import { SectionEditor } from "./SectionEditor";
import { CatalogPreview } from "./CatalogPreview";
import { Thumb, PublicInfo, Devices, ProductFields, LogoSettings } from "./CatalogFields";
import { ThemePicker } from "./ThemePicker";
import { ItemAction } from "./ItemAction";
import { BusinessInput } from "./BusinessInput";
import { useEffect, useMemo, useState } from "react";
import { MediaLibrary, type MediaTarget } from "./MediaLibrary";
import { todayEcuador } from "../member/finance/input";
import { ActivityIndicator, View, Linking, Text } from "react-native";
import { api, apiOrigin, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, s } from "../member/ui";
import {
  Sheet,
  DateField,
  Chips,
  Field,
  FormError,
  GhostButton,
  PrimaryButton,
  Segmented,
} from "../member/finance/kit";
import { useMovementDraft } from "../updateAccess";
import { money, type Workshop } from "./model";
import { when } from "./orders";
import type { Task } from "./OrderSheet";
import {
  editor,
  validAddress,
  suggestAddress,
  emptyLine,
  sectionImages,
  logoSource,
  checkAccent,
  webSettings,
  type Profile,
  groupRequests,
  inquiryLabel,
  choices,
  toggleProduct,
  type Catalog,
  type Inquiry,
  type Inbox,
} from "./catalog";

type Props = {
  archived: (quote: string) => void;
  calendarSaved: (days: string[]) => void;
  onEditing: (value: boolean) => void;
  session: Session;
  data: Workshop;
  open: (task: Task) => void;
};
export function CatalogPanel(props: Props) {
  const { session, data } = props;
  const [loaded, setLoaded] = useState<{ source: Workshop; inbox?: Inbox; error?: string }>();
  useEffect(() => {
    let active = true;
    api<Inbox>("business/catalog", session)
      .then((inbox) => {
        if (active) setLoaded({ source: data, inbox });
      })
      .catch((e) => {
        if (active) setLoaded({ source: data, error: e.message });
      });
    return () => {
      active = false;
    };
  }, [session, data]);
  if (!loaded || loaded.source !== data) return <ActivityIndicator />;
  if (!loaded.inbox)
    return <FormError text={loaded.error ?? "Actualiza la pantalla para volver a intentar."} />;
  return <Editor {...props} initial={loaded.inbox} />;
}
function Editor({
  session,
  data,
  open,
  initial,
  onEditing,
  archived,
  calendarSaved,
}: Props & { initial: Inbox }) {
  const [saved, setSaved] = useState(initial.catalog);
  const [sharing, setSharing] = useState<"card" | "studio">();
  const [slug, setSlug] = useState(saved?.slug ?? "");
  const invalidSlug = (!!slug || !!saved?.slug) && !validAddress(slug);
  const [section, show] = useState("design");
  const [search, filterProducts] = useState("");
  const [expanded, expand] = useState("");
  const [draft, setDraft] = useState(() => editor(saved));
  const suggestion = suggestAddress(draft.profile.name.trim() || data.shop.name);
  const [images, setImages] = useState(saved?.images ?? {});
  const change = (patch: Partial<Profile>) =>
    setDraft((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  const [library, openLibrary] = useState<{ target?: MediaTarget }>();
  function upload(kind: MediaTarget["kind"], apply: MediaTarget["apply"]) {
    openLibrary({ target: { kind, apply } });
  }
  const today = todayEcuador();
  const [day, pickDay] = useState(today);
  const [closed, setClosed] = useState(saved?.closed ?? []);
  const [fullscreen, enlarge] = useState(false);
  const [customColor, customize] = useState(false);
  const [accent, setAccent] = useState(saved?.accent ?? "");
  const [categories, setCategories] = useState<Record<string, string>>(saved?.categories ?? {});
  const [logo, setLogo] = useState<string>();
  const [intro, setIntro] = useState(saved?.intro ?? "");
  const [theme, setTheme] = useState<Catalog["theme"]>(saved?.theme ?? "miel");
  const [ids, setIds] = useState(saved?.products ?? []);
  const [requests, setRequests] = useState(initial.requests);
  const [tab, setTab] = useState<"design" | "inbox" | "stats">(requests.length ? "inbox" : "design");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [error, setError] = useState("");
  const groups = groupRequests(requests);
  const dirty =
    slug !== (saved?.slug ?? "") ||
    JSON.stringify(draft) !== JSON.stringify(editor(saved)) ||
    logo !== undefined ||
    accent !== (saved?.accent ?? "") ||
    closed.join() !== (saved?.closed ?? []).join() ||
    ids.some((id) => (categories[id] ?? "") !== (saved?.categories[id] ?? "")) ||
    intro !== (saved?.intro ?? "") ||
    theme !== (saved?.theme ?? "miel") ||
    ids.join() !== (saved?.products ?? []).join();
  useMovementDraft(dirty || busy);
  useEffect(() => {
    onEditing(dirty || busy);
    return () => onEditing(false);
  }, [dirty, busy, onEditing]);
  const link = apiOrigin + "/catalogo/" + (saved?.slug || saved?.code);
  async function send(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function confirm(title: string, message: string, action: () => Promise<void>) {
    setDialog({
      title,
      message,
      actions: [
        { label: "Volver", tone: "cancel" },
        { label: title, onPress: () => void send(action) },
      ],
    });
  }
  const logoUri =
    draft.profile.logoId && draft.profile.logoId !== saved?.profile?.logoId
      ? logoSource(undefined, images[draft.profile.logoId])
      : logoSource(logo, saved?.logo);
  function save(enabled: boolean) {
    const title = enabled
      ? saved?.enabled
        ? "Actualizar catálogo"
        : "Activar catálogo local"
      : "Pausar catálogo";
    confirm(
      title,
      enabled
        ? "Quien tenga el enlace local podrá ver tu marca, los datos de contacto que escribiste y las fichas seleccionadas con sus precios web."
        : "El enlace dejará de aceptar solicitudes. Se conservarán las solicitudes recibidas.",
      async () => {
        const result = await api<Catalog>("business/catalog", session, {
          ...(enabled ? webSettings(draft, ids, data.products) : {}),
          slug: enabled && slug ? slug : undefined,
          intro: enabled ? intro : (saved?.intro ?? ""),
          theme: enabled ? theme : (saved?.theme ?? theme),
          enabled,
          products: enabled ? ids : (saved?.products ?? []),
          accent: enabled ? checkAccent(accent) : saved?.accent,
          logo: enabled ? logo : undefined,
          categories: (enabled ? ids : (saved?.products ?? [])).map((product) => ({
            product,
            label: (enabled ? categories : saved?.categories)?.[product] ?? "",
          })),
          closed: enabled ? closed.filter((d) => d >= today) : saved?.closed,
          version: saved?.version ?? 0,
        });
        setSaved(result);
        calendarSaved(result.closed);
        if (enabled) {
          expand("");
          setDraft(editor(result));
          setImages(result.images ?? {});
          setIds(result.products);
          setSlug(result.slug ?? "");
          setIntro(result.intro);
          setLogo(undefined);
          setClosed(result.closed);
          setCategories(result.categories);
        }
      },
    );
  }
  async function quote(request: Inquiry) {
    const quote = await api<Workshop["quotes"][number]>("business/review", session, {
      id: request.id,
      action: "quote",
    });
    open({ kind: "create", quote, request });
  }
  const products = useMemo(
    () =>
      choices(data.products, ids).sort(
        (a, b) => (ids.indexOf(a.id) + 1 || 31) - (ids.indexOf(b.id) + 1 || 31),
      ),
    [data.products, ids],
  );
  const sample = useMemo(() => products.slice(0, 3).map((p) => p.id), [products]);
  const sampling = !saved && !ids.length && sample.length > 0;
  const visible = useMemo(
    () =>
      products.filter((p) =>
        expanded ? p.id === expanded : p.name.toLowerCase().includes(search.toLowerCase().trim()),
      ),
    [products, expanded, search],
  );
  const preview = (
    <CatalogPreview
      expanded={fullscreen}
      session={session}
      images={images}
      draft={draft}
      name={data.shop.name}
      ids={sampling ? sample : ids}
      products={products}
      theme={theme}
      accent={accent}
      intro={intro}
      categories={categories}
      focus={section === "products" ? expanded : ""}
      logo={logoUri}
    />
  );
  return (
    <>
      <Segmented
        adaptive
        value={tab}
        options={[
          { value: "design", label: "Mi página" },
          { value: "inbox", label: groups.length ? "Bandeja " + groups.length : "Bandeja" },
          { value: "stats", label: "Métricas" },
        ]}
        onChange={setTab}
      />
      {tab === "stats" ? (
        <CatalogStats session={session} />
      ) : tab === "inbox" ? (
        <>
          <Text style={s.small}>
            Solicitudes pendientes · {groups.length}
            {"\n"}
            Desliza hacia abajo para actualizar. Cotizar conserva el precio solicitado. Solo la confirmación
            reserva tiempo en tu agenda.
          </Text>
          {!requests.length && (
            <Card>
              <Text style={s.label}>Sin solicitudes pendientes</Text>
            </Card>
          )}
          {groups.map(({ id, items, total }) => {
            const first = items[0];
            const sameNotes = items.every((item) => item.notes === first.notes);
            const notes = sameNotes
              ? first.notes
              : items
                  .filter((item) => item.notes)
                  .map((item) => inquiryLabel(item, data.products) + " · " + item.notes)
                  .join("\n");
            return (
              <Card key={id}>
                <Eyebrow>Entrega solicitada · {when(first.delivery)}</Eyebrow>
                <Text style={s.title}>{first.name}</Text>
                <Text selectable style={s.text}>
                  {first.phone}
                </Text>
                {sameNotes && !!first.notes && <Text style={s.text}>{first.notes}</Text>}
                <Text style={s.label}>Por revisar · {money(total)}</Text>
                {first.cart && (
                  <>
                    <PrimaryButton
                      label="Revisar venta completa"
                      disabled={dirty}
                      busy={busy}
                      onPress={() =>
                        void send(async () => {
                          const { lines } = await api<{ lines: Workshop["quotes"] }>(
                            "business/sale-preview",
                            session,
                            { cart: first.cart },
                          );
                          open({
                            kind: "sale",
                            cart: first.cart!,
                            draft: { lines, request: { ...first, notes } },
                          });
                        })
                      }
                    />
                    <Text style={s.small}>
                      Puedes gestionar una sola entrega o tramitar cada producto por separado.
                    </Text>
                  </>
                )}
                {items.map((r) => {
                  const name = inquiryLabel(r, data.products);
                  const label = r.quote ? "Retomar pedido" : "Cotizar y revisar";
                  const review = () => void send(() => quote(r));
                  return (
                    <View
                      key={r.id}
                      style={{ gap: 10, borderTopWidth: 1, borderColor: "#E4E1D6", paddingTop: 12 }}
                    >
                      <Text style={s.label}>
                        {r.quantity} × {name} · {money(r.quantity * r.price)}
                      </Text>
                      {!sameNotes && !!r.notes && <Text style={s.text}>{r.notes}</Text>}
                      <View
                        style={
                          first.cart
                            ? {
                                flexDirection: "row",
                                flexWrap: "wrap",
                                justifyContent: "space-between",
                                columnGap: 12,
                              }
                            : undefined
                        }
                      >
                        {first.cart ? (
                          <ItemAction
                            icon="document-text-outline"
                            item={name}
                            label={label}
                            disabled={busy || dirty}
                            onPress={review}
                          />
                        ) : (
                          <PrimaryButton label={label} busy={busy} disabled={dirty} onPress={review} />
                        )}
                        <ItemAction
                          icon="archive-outline"
                          item={name}
                          label="Archivar"
                          disabled={busy}
                          onPress={() =>
                            confirm(
                              "Archivar producto",
                              "Este producto saldrá de la bandeja. El cliente verá que no se aceptó. Las cotizaciones se conservan.",
                              async () => {
                                await api("business/review", session, { id: r.id, action: "archive" });
                                setRequests(requests.filter((i) => i.id !== r.id));
                                if (r.quote) archived(r.quote);
                              },
                            )
                          }
                        />
                      </View>
                      {dirty && (
                        <Text style={s.small}>
                          Guarda o descarta tus cambios de diseño antes de abrir el pedido.
                        </Text>
                      )}
                    </View>
                  );
                })}
              </Card>
            );
          })}
        </>
      ) : (
        <>
          <Card>
            <Eyebrow>{saved?.enabled ? "Activo en local" : "Catálogo inactivo"}</Eyebrow>
            {saved?.enabled ? (
              <>
                <Text selectable style={s.small}>
                  {link}
                </Text>
                <PrimaryButton
                  label="Abrir catálogo guardado"
                  busy={busy}
                  onPress={() =>
                    void send(async () => {
                      await Linking.openURL(link);
                    })
                  }
                />
                <GhostButton
                  label="Compartir tarjeta, QR o enlace"
                  disabled={busy}
                  onPress={() => setSharing("card")}
                />
                <GhostButton
                  label="Estudio de publicaciones"
                  disabled={busy}
                  onPress={() => setSharing("studio")}
                />
                {sharing === "studio" && (
                  <PublicationStudio
                    link={link}
                    catalog={saved}
                    name={data.shop.name}
                    close={() => setSharing(undefined)}
                  />
                )}
                {sharing === "card" && (
                  <CatalogShare
                    link={link}
                    catalog={saved}
                    name={data.shop.name}
                    close={() => setSharing(undefined)}
                  />
                )}
                {dirty && <Text style={s.small}>Se comparte la última versión guardada.</Text>}
                <GhostButton label="Pausar catálogo" disabled={busy} onPress={() => save(false)} />
              </>
            ) : (
              <Text style={s.text}>
                Elige productos, añade tu logo y ajusta el diseño. Prueba la página en móvil y computadora
                antes de activarla.
              </Text>
            )}
          </Card>
          {sampling && section !== "products" && (
            <Card>
              <Eyebrow>Así se vería tu tienda</Eyebrow>
              <Text style={s.text}>
                Prueba con {sample.length === 1 ? "tu producto" : "estos " + sample.length + " productos"} y
                sus precios actuales. Solo tú ves este borrador.
              </Text>
              <Text style={s.small}>
                {products
                  .slice(0, 3)
                  .map((p) => p.name + " · " + money(p.price))
                  .join("\n")}
              </Text>
              <PrimaryButton label="Usar esta selección" disabled={busy} onPress={() => setIds(sample)} />
              <GhostButton label="Elegir otros productos" onPress={() => show("products")} />
            </Card>
          )}
          {!products.length && (
            <Text style={s.text}>
              Para mostrar precios y fotos, crea un producto vinculado a una receta. Mientras tanto puedes
              diseñar la portada.
            </Text>
          )}
          {!fullscreen && section !== "products" && preview}
          <GhostButton
            label={section === "products" ? "Ver productos en la página" : "Ampliar vista previa"}
            onPress={() => enlarge(true)}
          />
          {section === "design" && (
            <>
              <GhostButton
                label={
                  draft.profile.cover || draft.profile.mobileCover
                    ? "Cambiar portada en ambas pantallas"
                    : "Subir o elegir foto de portada"
                }
                disabled={busy}
                onPress={() =>
                  upload("cover", (cover) =>
                    change({ cover, ...(draft.profile.mobileCover ? { mobileCover: cover } : {}) }),
                  )
                }
              />
              <GhostButton
                label={logoUri ? "Cambiar logo" : "Añadir mi logo"}
                disabled={busy}
                onPress={() =>
                  upload("logo", (logoId) => {
                    setLogo(undefined);
                    change({ logoId });
                  })
                }
              />
            </>
          )}
          <Segmented
            adaptive
            value={section}
            onChange={show}
            options={[
              { value: "design", label: "Diseño" },
              { value: "brand", label: "Marca" },
              { value: "products", label: "Productos · " + ids.length },
              { value: "days", label: "Fechas" },
            ]}
          />
          <View style={{ flexDirection: "row", gap: 6 }}>
            <View style={{ flex: 1 }}>
              <GhostButton
                label={"Secciones · " + (draft.profile.sections?.length ?? 0)}
                disabled={busy}
                onPress={() => show("sections")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <GhostButton label="Biblioteca" disabled={busy} onPress={() => openLibrary({})} />
            </View>
          </View>
          <GhostButton
            label={
              draft.profile.campaign
                ? "Promociones · " + draft.profile.campaign.percent + " %"
                : "Promociones"
            }
            disabled={busy}
            onPress={() => show("campaign")}
          />
          <View style={{ gap: 14 }} pointerEvents={busy ? "none" : "auto"}>
            {section === "campaign" && (
              <CampaignEditor
                session={session}
                ids={ids}
                products={products}
                draft={draft}
                busy={busy}
                today={today}
                change={(campaign) => change({ campaign })}
              />
            )}
            {section === "sections" && (
              <SectionEditor
                blocks={draft.profile.sections ?? []}
                change={(sections) => change({ sections: sections.length ? sections : undefined })}
                ids={ids}
                products={products}
                images={images}
                choose={(apply) => upload("promo", apply)}
                busy={busy}
              />
            )}
            {section === "design" && (
              <>
                <Card>
                  <ThemePicker
                    theme={theme}
                    select={setTheme}
                    active={!!saved?.enabled}
                    busy={busy}
                    preview={(useSaved) =>
                      void send(async () => {
                        await Linking.openURL(
                          useSaved ? link + "?vista=" + theme : apiOrigin + "/catalogo/vista/" + theme,
                        );
                      })
                    }
                  />
                </Card>
                <Card>
                  <Field label="Color de los botones y detalles">
                    <Text style={s.small}>
                      Toca un color y mira cómo cambia tu tienda. Puedes conservar el de la plantilla.
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                      {[
                        ["", "Plantilla"],
                        ["#1E4D2B", "Verde"],
                        ["#903D22", "Terracota"],
                        ["#283C70", "Azul"],
                        ["#79345F", "Ciruela"],
                      ].map(([color, label]) => (
                        <Tap
                          key={label}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: accent === color }}
                          accessibilityLabel={label}
                          onPress={() => {
                            setAccent(color);
                            customize(false);
                          }}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            paddingHorizontal: 12,
                            minHeight: 48,
                            gap: 8,
                            borderRadius: 24,
                            borderWidth: 1,
                            borderColor: accent === color ? brand.forest : brand.line,
                            backgroundColor: accent === color ? brand.paper : brand.surface,
                          }}
                        >
                          {!!color && (
                            <View
                              style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color }}
                            />
                          )}
                          <Text style={s.label}>
                            {accent === color ? "✓ " : ""}
                            {label}
                          </Text>
                        </Tap>
                      ))}
                    </View>
                    <GhostButton
                      label={customColor ? "Cerrar color personalizado" : "Tengo el código de mi marca"}
                      onPress={() => customize(!customColor)}
                    />
                    {(customColor || (!!accent && !/^#[a-f0-9]{6}$/i.test(accent))) && (
                      <>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 17,
                              borderWidth: 1,
                              borderColor: "#BBB",
                              backgroundColor: /^#[a-f0-9]{6}$/i.test(accent) ? accent : "transparent",
                            }}
                          />
                          <View style={{ flex: 1 }}>
                            <BusinessInput
                              accessibilityLabel="Color personalizado"
                              placeholder="#RRGGBB"
                              maxLength={7}
                              autoCapitalize="characters"
                              autoCorrect={false}
                              editable={!busy}
                              value={accent}
                              onChangeText={(text) => {
                                const hex = text.replace(/^#/, "").toUpperCase().slice(0, 6);
                                setAccent(hex ? "#" + hex : "");
                              }}
                            />
                          </View>
                        </View>
                        <Text style={s.small}>
                          Introduce el código de tu marca. Si es muy claro, los botones usan un tono más
                          oscuro.
                        </Text>
                      </>
                    )}
                  </Field>
                  <Field label="Tipografía de títulos">
                    <Chips
                      items={[
                        { key: "auto", label: "Plantilla" },
                        { key: "serif", label: "Clásica" },
                        { key: "sans", label: "Moderna" },
                      ]}
                      selected={draft.profile.titleFont ?? "auto"}
                      onPick={(key) => change({ titleFont: key as Profile["titleFont"] })}
                    />
                  </Field>
                  <Field label="Anuncio superior">
                    <BusinessInput
                      accessibilityLabel="Anuncio superior"
                      value={draft.profile.announcement ?? ""}
                      editable={!busy}
                      onChangeText={(announcement) => change({ announcement })}
                      maxLength={120}
                      placeholder="Envíos gratuitos los viernes"
                    />
                  </Field>
                  <Field label="Datos y contacto">
                    <Chips
                      items={[
                        { key: "top", label: "Tras la portada" },
                        { key: "bottom", label: "Al final" },
                      ]}
                      selected={draft.profile.infoPosition ?? "top"}
                      onPick={(key) => change({ infoPosition: key as Profile["infoPosition"] })}
                    />
                  </Field>
                </Card>
                <Card>
                  <Devices
                    profile={draft.profile}
                    change={change}
                    busy={busy}
                    images={images}
                    upload={upload}
                  />
                </Card>
              </>
            )}
            {section === "brand" && (
              <>
                <Card>
                  <Eyebrow>Identidad del negocio</Eyebrow>
                  <Field label="Dirección de tu tienda">
                    <BusinessInput
                      accessibilityLabel="Dirección de tu tienda"
                      value={slug}
                      editable={!busy}
                      maxLength={32}
                      autoCorrect={false}
                      autoCapitalize="none"
                      placeholder={suggestion || "mi-tienda"}
                      invalid={invalidSlug}
                      onChangeText={(value) => setSlug(value.toLowerCase())}
                    />
                    {invalidSlug ? (
                      <FormError text="Usa de 3 a 32 letras sin tildes, números o guiones entre palabras. Vista y borrador están reservados." />
                    ) : (
                      <Text style={s.small}>
                        {slug ? "/catalogo/" + slug : "Opcional. Puedes conservar el enlace automático."}
                      </Text>
                    )}
                    {suggestion && !slug && (
                      <GhostButton
                        label={"Usar " + suggestion}
                        disabled={busy}
                        onPress={() => setSlug(suggestion)}
                      />
                    )}
                    {!!slug && slug !== saved?.slug && (
                      <Text style={s.small}>
                        Al guardar, esta dirección quedará asociada a tu negocio. Tus enlaces anteriores
                        seguirán funcionando.
                      </Text>
                    )}
                  </Field>
                  <LogoSettings
                    profile={draft.profile}
                    change={change}
                    name={draft.profile.name.trim() || data.shop.name}
                    uri={logoUri}
                    busy={busy}
                    choose={() =>
                      upload("logo", (logoId) => {
                        setLogo(undefined);
                        change({ logoId });
                      })
                    }
                    remove={() => {
                      change({ logoId: undefined });
                      setLogo("");
                    }}
                  />
                  <Field label="Foto de la tarjeta digital">
                    {draft.profile.cardImage && images[draft.profile.cardImage] && (
                      <Thumb ratio={2} value={images[draft.profile.cardImage]} />
                    )}
                    <Text style={s.small}>
                      Al guardar, la foto será pública en la tarjeta y la vista previa del enlace. La portada
                      de tu página se conserva.
                    </Text>
                    <GhostButton
                      label={draft.profile.cardImage ? "Cambiar foto" : "Elegir de la biblioteca"}
                      disabled={busy}
                      onPress={() => upload("cardImage", (cardImage) => change({ cardImage }))}
                    />
                    {draft.profile.cardImage && (
                      <GhostButton
                        label="Quitar de la tarjeta"
                        disabled={busy}
                        onPress={() => change({ cardImage: undefined })}
                      />
                    )}
                  </Field>
                  <Field label="Presentación">
                    <BusinessInput
                      accessibilityLabel="Presentación"
                      editable={!busy}
                      value={intro}
                      onChangeText={setIntro}
                      multiline
                      maxLength={180}
                    />
                  </Field>
                </Card>
                <Card>
                  <Eyebrow>Información pública</Eyebrow>
                  <Text style={s.small}>
                    Solo se muestran los datos que completes. Si dejas el nombre vacío, se usará{" "}
                    {data.shop.name}.
                  </Text>
                  <PublicInfo profile={draft.profile} change={change} busy={busy} name={data.shop.name} />
                </Card>
              </>
            )}
            {section === "days" && (
              <Card>
                <Eyebrow>Fechas sin entrega</Eyebrow>
                <Text style={s.small}>
                  Las solicitudes web nuevas y los cambios de entrega deberán usar otro día. Los pedidos ya
                  confirmados se conservan.
                </Text>
                <DateField value={day} onChange={pickDay} today={today} min={today} />
                <GhostButton
                  label={closed.includes(day) ? "Fecha bloqueada" : "Bloquear fecha"}
                  disabled={busy || closed.includes(day) || closed.filter((d) => d >= today).length >= 365}
                  onPress={() => setClosed([...closed, day].sort())}
                />
                {closed
                  .filter((d) => d >= today)
                  .map((d) => (
                    <GhostButton
                      key={d}
                      label={"Reabrir " + d.split("-").reverse().join("/")}
                      disabled={busy}
                      onPress={() => setClosed(closed.filter((v) => v !== d))}
                    />
                  ))}
              </Card>
            )}
            {section === "products" && (
              <>
                {!expanded && (
                  <>
                    <Text style={s.label}>{ids.length} de 30 productos elegidos</Text>
                    <Text style={s.small}>
                      Solo productos con receta. Elegir otra versión reemplaza la anterior al guardar.
                    </Text>
                    {products.length > 5 && (
                      <BusinessInput
                        accessibilityLabel="Buscar producto"
                        placeholder="Buscar producto"
                        value={search}
                        onChangeText={filterProducts}
                      />
                    )}
                    {!visible.length && (
                      <Text style={s.small}>
                        {search
                          ? "No hay coincidencias."
                          : "Vincula un producto a su receta para incluirlo aquí."}
                      </Text>
                    )}
                  </>
                )}
                {visible.map((p) => {
                  const index = ids.indexOf(p.id);
                  const line = draft.lines[p.id] ?? emptyLine;
                  const editing = index >= 0 && expanded === p.id;
                  const title = line.variantGroup?.trim().replace(/\s+/g, " ") ?? "";
                  const otherTitles = editing
                    ? ids
                        .filter((id) => id !== p.id)
                        .map((id) => draft.lines[id]?.variantGroup?.trim().replace(/\s+/g, " ") ?? "")
                        .filter(Boolean)
                    : [];
                  const matching = otherTitles.filter(
                    (name) => name.normalize("NFC").toLowerCase() === title.normalize("NFC").toLowerCase(),
                  ).length;
                  const suggestions = Array.from(new Set(otherTitles));
                  function assignGroup(variantGroup: string) {
                    setDraft((prev) => ({
                      ...prev,
                      lines: { ...prev.lines, [p.id]: { ...(prev.lines[p.id] ?? emptyLine), variantGroup } },
                    }));
                  }
                  function move(step: number) {
                    const order = ids.slice();
                    order.splice(index, 1);
                    order.splice(index + step, 0, p.id);
                    setIds(order);
                  }
                  return (
                    <Card key={p.id}>
                      <Eyebrow>
                        {index >= 0 ? "Posición " + (index + 1) + " · " : ""}Versión {p.revision}
                      </Eyebrow>
                      <Text style={s.label}>
                        {p.name} · {index >= 0 && line.price ? "$" + line.price : money(p.price)}
                      </Text>
                      {index >= 0 && !editing && !!title && <Text style={s.small}>Ficha · {title}</Text>}
                      {index >= 0 && (
                        <GhostButton
                          label={editing ? "Volver a productos" : "Editar ficha web"}
                          disabled={busy}
                          onPress={() => expand(editing ? "" : p.id)}
                        />
                      )}
                      {editing && (
                        <>
                          <GhostButton label="Ver esta ficha en la página" onPress={() => enlarge(true)} />
                          <Field label="Categoría opcional">
                            <BusinessInput
                              editable={!busy}
                              accessibilityLabel={"Categoría de " + p.name}
                              maxLength={32}
                              value={categories[p.id] ?? ""}
                              onChangeText={(label) => setCategories({ ...categories, [p.id]: label })}
                            />
                          </Field>
                          <Field label="Ficha compartida · Opcional">
                            <BusinessInput
                              accessibilityLabel="Nombre de la ficha compartida"
                              placeholder="Ej. Torta de chocolate"
                              value={line.variantGroup ?? ""}
                              maxLength={60}
                              editable={!busy}
                              onChangeText={assignGroup}
                            />
                            {!title && !!suggestions.length && (
                              <Chips
                                items={suggestions.map((label) => ({ key: label, label }))}
                                onPick={assignGroup}
                              />
                            )}
                          </Field>
                          <Text style={s.small}>
                            {matching
                              ? matching +
                                1 +
                                " variantes en esta ficha. Cada una conserva su receta y su precio."
                              : title
                                ? "Usa este título en otro producto para que aparezcan juntos en la tienda."
                                : "Agrupa tamaños o sabores bajo un mismo título. Déjalo vacío para vender este producto por separado."}
                          </Text>
                          <ProductFields
                            session={session}
                            item={p}
                            line={line}
                            busy={busy}
                            images={images}
                            upload={upload}
                            change={(patch) =>
                              setDraft((prev) => ({
                                ...prev,
                                lines: {
                                  ...prev.lines,
                                  [p.id]: { ...(prev.lines[p.id] ?? emptyLine), ...patch },
                                },
                              }))
                            }
                          />
                          {ids.length > 1 && (
                            <View style={{ flexDirection: "row", gap: 8 }}>
                              <View style={{ flex: 1 }}>
                                <GhostButton
                                  label="Subir"
                                  disabled={busy || index === 0}
                                  onPress={() => move(-1)}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <GhostButton
                                  label="Bajar"
                                  disabled={busy || index === ids.length - 1}
                                  onPress={() => move(1)}
                                />
                              </View>
                            </View>
                          )}
                        </>
                      )}
                      {(editing || index < 0) && (
                        <GhostButton
                          label={index >= 0 ? "Quitar del catálogo" : "Incluir producto"}
                          disabled={
                            busy ||
                            (index < 0 &&
                              ids.length >= 30 &&
                              !products.some((other) => other.family === p.family && ids.includes(other.id)))
                          }
                          onPress={() => {
                            const prior = data.products.find(
                              (item) => item.family === p.family && ids.includes(item.id),
                            );
                            const group = prior && draft.lines[prior.id]?.variantGroup;
                            if (index < 0 && group && !draft.lines[p.id]) {
                              setDraft((prev) => ({
                                ...prev,
                                lines: { ...prev.lines, [p.id]: { ...emptyLine, variantGroup: group } },
                              }));
                            }
                            setIds(toggleProduct(data.products, ids, p));
                            expand(index >= 0 ? "" : p.id);
                          }}
                        />
                      )}
                    </Card>
                  );
                })}
              </>
            )}
          </View>
          <GhostButton label="Ver página con mis cambios" onPress={() => enlarge(true)} />
          {!ids.length && (
            <Text style={s.small}>En Productos, incluye al menos una ficha para activar tu página.</Text>
          )}
          <PrimaryButton
            label={saved?.enabled ? "Guardar cambios" : "Activar catálogo local"}
            disabled={invalidSlug || !ids.length || ids.length > 30 || (!!saved?.enabled && !dirty)}
            busy={busy}
            onPress={() => save(true)}
          />
          {dirty && (
            <GhostButton
              label="Descartar cambios"
              disabled={busy}
              onPress={() =>
                confirm("Descartar cambios", "Se recuperará el último diseño guardado.", async () => {
                  setDraft(editor(saved));
                  setImages(saved?.images ?? {});
                  expand("");
                  filterProducts("");
                  setIds(saved?.products ?? []);
                  setAccent(saved?.accent ?? "");
                  setLogo(undefined);
                  setClosed(saved?.closed ?? []);
                  setCategories(saved?.categories ?? {});
                  setTheme(saved?.theme ?? "miel");
                  setSlug(saved?.slug ?? "");
                  setIntro(saved?.intro ?? "");
                })
              }
            />
          )}
        </>
      )}
      <FormError text={error} />
      {fullscreen && (
        <Sheet
          visible
          fullHeight
          title="Vista previa privada"
          subtitle={sampling ? "Con productos de muestra" : data.shop.name}
          onClose={() => enlarge(false)}
        >
          {preview}
          <GhostButton label="Volver a editar" onPress={() => enlarge(false)} />
        </Sheet>
      )}
      {library && (
        <MediaLibrary
          session={session}
          target={library.target}
          close={() => openLibrary(undefined)}
          legacyLogo={!!saved?.logo && !saved.profile?.logoId}
          protectedIds={
            new Set(
              [
                ...sectionImages(draft.profile),
                draft.profile.logoId,
                draft.profile.cover,
                draft.profile.mobileCover,
                draft.profile.cardImage,
                ...ids.flatMap((id) => [draft.lines[id]?.image, ...(draft.lines[id]?.gallery ?? [])]),
              ].filter((id): id is string => !!id),
            )
          }
          selected={(id, thumb) => {
            setImages((prev) => ({ ...prev, [id]: thumb }));
            library.target?.apply(id);
            openLibrary(undefined);
          }}
        />
      )}
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
