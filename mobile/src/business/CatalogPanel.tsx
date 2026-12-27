import { VisualEdit } from "./VisualEdit";
import type { DraftTarget, PreviewInput } from "./draftShop";
import { ItemIcon } from "./ItemIcon";
import { StoreGuide, titles, steps, type Step } from "./StoreGuide";
import { reviewStore } from "./storeReview";
import { Details } from "./Details";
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
  manageProducts: () => void;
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
  manageProducts,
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
  const [section, setSection] = useState<Step>();
  const [returnToReview, setReturnToReview] = useState(false);
  function show(step?: Step, correcting = false) {
    setReturnToReview(correcting);
    setError("");
    expand("");
    filterProducts("");
    setSection(step);
  }
  const [search, filterProducts] = useState("");
  const [expanded, expand] = useState("");
  const [draft, setDraft] = useState(() => editor(saved));
  const suggestion = suggestAddress(draft.profile.name.trim() || data.shop.name);
  const [images, setImages] = useState(saved?.images ?? {});
  const change = (patch: Partial<Profile>) =>
    setDraft((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  const [library, openLibrary] = useState<{ target?: MediaTarget; protectedIds?: string[] }>();
  function upload(kind: MediaTarget["kind"], apply: MediaTarget["apply"]) {
    openLibrary({ target: { kind, apply } });
  }
  const today = todayEcuador();
  const [day, pickDay] = useState(today);
  const [closed, setClosed] = useState(saved?.closed ?? []);
  const [mode, setMode] = useState<"edit" | "view">("view");
  const [target, editTarget] = useState<DraftTarget>();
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
          show();
          setAccent(result.accent ?? "");
          setTheme(result.theme);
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
  const selectedFamilies = useMemo(() => {
    const selected = new Set(ids);
    return new Map(products.filter((p) => selected.has(p.id)).map((p) => [p.family, p]));
  }, [products, ids]);
  const sample = useMemo(() => products.slice(0, 3).map((p) => p.id), [products]);
  const sampling = !saved && !ids.length && sample.length > 0;
  const visible = useMemo(
    () =>
      products.filter((p) =>
        expanded ? p.id === expanded : p.name.toLowerCase().includes(search.toLowerCase().trim()),
      ),
    [products, expanded, search],
  );
  const profile = draft.profile;
  const name = profile.name.trim() || data.shop.name;
  const contact = [
    profile.whatsapp && "WhatsApp " + profile.whatsapp,
    profile.instagram && "@" + profile.instagram,
    profile.location,
    profile.hours,
  ]
    .filter(Boolean)
    .join(" · ");
  const review =
    section === "review" ? reviewStore(slug, saved?.slug, accent, draft, ids, data.products) : undefined;
  const position = section ? steps.indexOf(section) : -1;
  const next = returnToReview ? "review" : position >= 0 ? steps[position + 1] : undefined;
  const input: PreviewInput = {
    draft,
    name: data.shop.name,
    ids: sampling ? sample : ids,
    products,
    theme,
    accent,
    intro,
    categories,
    focus: section === "products" ? expanded : "",
    logo: logoUri,
  };
  function startPreview(next: "view" | "edit") {
    setMode(next);
    enlarge(true);
  }
  return (
    <>
      <Segmented
        adaptive
        value={tab}
        options={[
          { value: "design", label: "Mi página" },
          { value: "inbox", label: groups.length ? "Bandeja " + groups.length : "Bandeja" },
          { value: "stats", label: "Resultados" },
        ]}
        onChange={setTab}
      />
      {tab === "stats" ? (
        <CatalogStats session={session} />
      ) : tab === "inbox" ? (
        <>
          <Text style={s.small}>
            Desliza hacia abajo para actualizar. Al cotizar conservas el precio solicitado. Solo se reserva
            tiempo al confirmar el pedido.
          </Text>
          {!requests.length && (
            <Card>
              <Text style={s.label}>Sin solicitudes pendientes</Text>
              <Text style={s.text}>
                {saved?.enabled
                  ? "Aquí verás lo que tus clientes pidan desde la página."
                  : "Cuando actives tu página, aquí podrás revisar lo que pide cada cliente."}
              </Text>
              <GhostButton label="Ir a mi página" onPress={() => setTab("design")} />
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
          <StoreGuide
            name={name}
            theme={theme}
            color={data.identity?.theme}
            count={ids.length}
            active={saved?.enabled}
            dirty={dirty}
            show={show}
            preview={() => startPreview("edit")}
            library={() => openLibrary({})}
            contact={contact}
            busy={busy}
          />
          {saved?.enabled && (
            <Card>
              <Details label="Compartir o pausar mi página">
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
              </Details>
            </Card>
          )}
          {section && (
            <Sheet
              visible
              fullHeight
              title={expanded ? "Editar ficha" : titles[section]}
              subtitle={position >= 0 ? "Paso " + (position + 1) + " de 4 · " + name : name}
              pageKey={section + expanded}
              busy={busy}
              onClose={() => (expanded ? expand("") : show(returnToReview ? "review" : undefined))}
              footer={
                <View style={{ gap: 6 }}>
                  <FormError text={error} />
                  <GhostButton
                    label={sampling ? "Vista previa con ejemplos" : "Vista previa privada"}
                    disabled={busy}
                    onPress={() => startPreview("view")}
                  />
                  {expanded ? (
                    <PrimaryButton label="Volver a productos" onPress={() => expand("")} />
                  ) : review ? (
                    review.step ? (
                      <PrimaryButton
                        label={"Revisar " + titles[review.step].toLowerCase()}
                        onPress={() => show(review.step, true)}
                      />
                    ) : (
                      <PrimaryButton
                        label={
                          saved?.enabled
                            ? dirty
                              ? "Guardar cambios"
                              : "Volver a mi página"
                            : "Activar catálogo local"
                        }
                        busy={busy}
                        onPress={() => (saved?.enabled && !dirty ? show() : save(true))}
                      />
                    )
                  ) : (
                    <PrimaryButton
                      label={
                        returnToReview
                          ? "Volver a la revisión"
                          : next
                            ? "Siguiente · " + titles[next]
                            : "Volver a mi página"
                      }
                      disabled={busy}
                      onPress={() => show(next)}
                    />
                  )}
                </View>
              }
            >
              {position > 0 && !returnToReview && (
                <GhostButton
                  disabled={busy}
                  label={"Atrás · " + titles[steps[position - 1]]}
                  onPress={() => show(steps[position - 1])}
                />
              )}
              {review && (
                <>
                  {review.message && <FormError text={review.message} />}
                  <Card>
                    <Eyebrow>Lo que verán tus clientes</Eyebrow>
                    <Text style={s.label}>{name}</Text>
                    {!!intro && <Text style={s.text}>{intro}</Text>}
                    <Text style={s.text}>{contact || "Sin datos públicos de contacto"}</Text>
                    <Text style={s.small}>
                      {slug ? "/catalogo/" + slug : saved ? link : "SOMA creará el enlace al activar."}
                    </Text>
                    <GhostButton
                      disabled={busy}
                      label="Editar datos públicos"
                      onPress={() => show("brand", true)}
                    />
                  </Card>
                  {review.items && (
                    <Card>
                      <Eyebrow>Precios en la página</Eyebrow>
                      {profile.campaign && (
                        <Text style={s.small}>
                          Precios antes del descuento del {profile.campaign.percent} % en productos que
                          cumplan la promoción.
                        </Text>
                      )}
                      {review.items.map((item) => (
                        <View key={item.id} style={s.row}>
                          <View style={{ flex: 1 }}>
                            <Text style={s.label}>{item.name}</Text>
                            {!item.photo && <Text style={s.small}>Sin foto</Text>}
                          </View>
                          <Text style={s.label}>{money(item.price)}</Text>
                        </View>
                      ))}
                      <GhostButton
                        disabled={busy}
                        label="Cambiar productos o precios"
                        onPress={() => show("products", true)}
                      />
                    </Card>
                  )}
                  <Text style={s.small}>Fechas sin entrega · {closed.filter((d) => d >= today).length}</Text>
                  <Text style={s.small}>
                    Solo quienes tengan acceso al enlace local podrán ver la versión guardada. Revisa las
                    fotos y los textos en la vista previa.
                  </Text>
                </>
              )}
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
                      <Details
                        label="Personalizar colores, letras y avisos"
                        initiallyOpen={!!accent && !/^#[a-f0-9]{6}$/i.test(accent)}
                      >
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
                                    style={{
                                      width: 22,
                                      height: 22,
                                      borderRadius: 11,
                                      backgroundColor: color,
                                    }}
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
                      </Details>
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
                      <Field label="Presentación">
                        <BusinessInput
                          accessibilityLabel="Presentación"
                          placeholder="Pan fresco cada mañana. Pide hoy para mañana."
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
                    <Card>
                      <Details label="Enlace y tarjeta para compartir" initiallyOpen={invalidSlug}>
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
                              {slug
                                ? "/catalogo/" + slug
                                : "Opcional. Puedes conservar el enlace automático."}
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
                        <Field label="Foto de la tarjeta digital">
                          {draft.profile.cardImage && images[draft.profile.cardImage] && (
                            <Thumb ratio={2} value={images[draft.profile.cardImage]} />
                          )}
                          <Text style={s.small}>
                            Al guardar, la foto será pública en la tarjeta y la vista previa del enlace. La
                            portada de tu página se conserva.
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
                      </Details>
                    </Card>{" "}
                  </>
                )}
                {section === "days" && (
                  <Card>
                    <Eyebrow>Fechas sin entrega</Eyebrow>
                    <Text style={s.small}>
                      Las solicitudes web nuevas y los cambios de entrega deberán usar otro día. Los pedidos
                      ya confirmados se conservan.
                    </Text>
                    <DateField value={day} onChange={pickDay} today={today} min={today} />
                    <GhostButton
                      label={closed.includes(day) ? "Fecha bloqueada" : "Bloquear fecha"}
                      disabled={
                        busy || closed.includes(day) || closed.filter((d) => d >= today).length >= 365
                      }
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
                        {!!products.length && (
                          <Text style={s.small}>
                            Elige productos con receta. En «Editar ficha web» puedes cambiar la foto y el
                            precio solo para tu página.
                          </Text>
                        )}
                        {sampling && sample.length > 1 && !search && (
                          <GhostButton
                            label={
                              products.length > sample.length
                                ? "Incluir los primeros 3"
                                : "Incluir los " + sample.length + " productos"
                            }
                            onPress={() => setIds(sample)}
                          />
                        )}
                        {!products.length && (
                          <GhostButton
                            label="Ir a mis productos"
                            onPress={() => {
                              show();
                              manageProducts();
                            }}
                          />
                        )}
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
                        (name) =>
                          name.normalize("NFC").toLowerCase() === title.normalize("NFC").toLowerCase(),
                      ).length;
                      const suggestions = Array.from(new Set(otherTitles));
                      function assignGroup(variantGroup: string) {
                        setDraft((prev) => ({
                          ...prev,
                          lines: {
                            ...prev.lines,
                            [p.id]: { ...(prev.lines[p.id] ?? emptyLine), variantGroup },
                          },
                        }));
                      }
                      function move(step: number) {
                        const order = ids.slice();
                        order.splice(index, 1);
                        order.splice(index + step, 0, p.id);
                        setIds(order);
                      }
                      const prior = selectedFamilies.get(p.family);
                      return (
                        <Card key={p.id}>
                          <View style={[s.row, { gap: 10 }]}>
                            {!editing && <ItemIcon name={p.name} icon={p.icon ?? undefined} size={54} />}
                            <View style={{ flex: 1, gap: 4 }}>
                              <Text style={s.label}>{p.name}</Text>
                              <Text style={s.text}>
                                {index >= 0 && line.price.trim() ? "$" + line.price : money(p.price)}
                              </Text>
                              <Text style={s.small}>
                                {index >= 0 ? "En tu página · " + (index + 1) + " · " : ""}Versión{" "}
                                {p.revision}
                              </Text>
                            </View>
                          </View>
                          {index >= 0 && !editing && !!title && <Text style={s.small}>Ficha · {title}</Text>}
                          {index >= 0 && !editing && (
                            <GhostButton
                              label="Editar ficha web"
                              disabled={busy}
                              onPress={() => expand(p.id)}
                            />
                          )}
                          {editing && (
                            <>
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
                              <Details label="Categoría y variantes">
                                {" "}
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
                              </Details>{" "}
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
                          <GhostButton
                            label={
                              index >= 0
                                ? "Quitar de la página"
                                : prior
                                  ? "Reemplazar versión " + prior.revision
                                  : "Incluir producto"
                            }
                            disabled={busy || (index < 0 && ids.length >= 30 && !prior)}
                            onPress={() => {
                              const group = prior && draft.lines[prior.id]?.variantGroup;
                              if (index < 0 && group && !draft.lines[p.id]) {
                                setDraft((prev) => ({
                                  ...prev,
                                  lines: { ...prev.lines, [p.id]: { ...emptyLine, variantGroup: group } },
                                }));
                              }
                              setIds(toggleProduct(data.products, ids, p));
                              expand("");
                            }}
                          />
                        </Card>
                      );
                    })}
                  </>
                )}
              </View>
            </Sheet>
          )}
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
      {!section && <FormError text={error} />}
      {fullscreen && (
        <Sheet
          visible
          fullHeight
          title={mode === "edit" ? "Editor visual" : "Vista previa privada"}
          subtitle={sampling ? "Con productos de muestra" : data.shop.name}
          onClose={() => enlarge(false)}
        >
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "edit", label: "Editar" },
              { value: "view", label: "Ver como cliente" },
            ]}
          />
          <CatalogPreview
            {...input}
            expanded
            session={session}
            images={images}
            editing={mode === "edit"}
            edit={editTarget}
          />
          {!section && dirty && (
            <PrimaryButton
              label="Revisar para guardar"
              onPress={() => {
                enlarge(false);
                show("review");
              }}
            />
          )}
          <GhostButton
            label={section ? "Volver al paso anterior" : "Volver a mi página"}
            onPress={() => enlarge(false)}
          />
        </Sheet>
      )}
      {target && (
        <VisualEdit
          input={input}
          target={target}
          session={session}
          images={images}
          sampling={sampling}
          close={() => editTarget(undefined)}
          upload={(kind, apply, protectedIds) => openLibrary({ target: { kind, apply }, protectedIds })}
          apply={(patch) => {
            setDraft({ profile: patch.profile, lines: patch.lines });
            setIntro(patch.intro);
            if (patch.logoChanged) setLogo(patch.profile.logoId ? undefined : "");
            if (patch.include) setIds([patch.include]);
            editTarget(undefined);
          }}
        />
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
                ...(library.protectedIds ?? []),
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
