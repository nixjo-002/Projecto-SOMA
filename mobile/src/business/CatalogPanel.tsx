import { storageOwner } from "./storageOwner";
import { loadStoreDraft, storeDraft, type StoreDraft } from "./storeDraft";
import { searchRows } from "./navigation";
import { palette } from "./panelIdentity";
import { StoreAssistant } from "./StoreAssistant";
import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, radius } from "../brand";
import { CatalogField } from "./CatalogForm";
import { VisualEdit } from "./VisualEdit";
import type { DraftTarget, PreviewInput } from "./draftShop";
import { ItemIcon } from "./ItemIcon";
import { StoreGuide, titles, steps, type Step } from "./StoreGuide";
import { reviewStore } from "./storeReview";
import { Details } from "./Details";

import { PublicationStudio } from "./PublicationStudio";
import { CatalogShare } from "./CatalogShare";
import { CatalogStats } from "./CatalogStats";
import { CampaignEditor } from "./CampaignEditor";
import { SectionEditor } from "./SectionEditor";
import { LivePreview } from "./LivePreview";
import { CatalogPreview, type PreviewDevice, type LiveArea } from "./CatalogPreview";
import { Thumb, PublicInfo, Devices, ProductFields, LogoSettings } from "./CatalogFields";
import { StoreColors, StoreFonts, ThemePicker } from "./ThemePicker";
import { RequestInbox } from "./RequestInbox";
import { orderNotes } from "./requestPlan";
import { BusinessInput } from "./BusinessInput";
import { useEffect, useMemo, useState, useRef } from "react";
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
  orderedChoices,
  toggleProduct,
  type Catalog,
  type Inquiry,
  type Inbox,
} from "./catalog";

type Props = {
  manageProducts: () => void;
  onRequests: (ids: string[]) => void;
  archived: (quote: string) => void;
  calendarSaved: (days: string[]) => void;
  onEditing: (value: boolean) => void;
  session: Session;
  data: Workshop;
  open: (task: Task) => void;
};
export function CatalogPanel(props: Props) {
  const { session, data } = props;
  const [loaded, setLoaded] = useState<{ source: Workshop; restored?: StoreDraft; warning?: string; inbox?: Inbox; error?: string }>();
  useEffect(() => {
    let active = true;
    api<Inbox>("business/catalog", session)
      .then(async (inbox) => {
        const local = await loadStoreDraft(storageOwner(session), data.shop.id, inbox.catalog)
          .catch(() => ({ warning: "No se pudo recuperar el borrador privado. Se muestra la página original." }));
        if (active) setLoaded({ source: data, inbox, ...local });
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
  return <Editor {...props} initial={loaded.inbox} restored={loaded.restored} warning={loaded.warning} />;
}
function Editor({
  manageProducts,
  session,
  data,
  open,
  initial, restored, warning,
  onEditing,
  archived,
  onRequests,
  calendarSaved,
}: Props & { initial: Inbox; restored?: StoreDraft; warning?: string }) {
  const [saved, setSaved] = useState(initial.catalog);
  const [sharing, setSharing] = useState<"card" | "studio">();
  const [slug, setSlug] = useState(restored?.slug ?? saved?.slug ?? "");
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
  const [draft, setDraft] = useState(() => restored?.draft ?? editor(saved));
  const suggestion = suggestAddress(draft.profile.name.trim() || data.shop.name);
  const [images, setImages] = useState<Record<string, string>>(() => ({ ...saved?.images, ...restored?.images }));
  const change = (patch: Partial<Profile>) =>
    setDraft((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  const [assisting, assist] = useState(false);
  const [library, openLibrary] = useState<{ target?: MediaTarget; protectedIds?: string[] }>();
  function upload(kind: MediaTarget["kind"], apply: MediaTarget["apply"]) {
    openLibrary({ target: { kind, apply } });
  }
  const today = todayEcuador();
  const [day, pickDay] = useState(today);
  const [closed, setClosed] = useState(restored?.closed ?? saved?.closed ?? []);
  const [mode, setMode] = useState<"edit" | "view">("view");
  const [target, editTarget] = useState<DraftTarget>();
  const [device, setDevice] = useState<PreviewDevice>("mobile");
  const [fullscreen, enlarge] = useState(false);

  const [accent, setAccent] = useState(restored?.accent ?? saved?.accent ?? "");
  const [categories, setCategories] = useState<Record<string, string>>(restored?.categories ?? saved?.categories ?? {});
  const [logo, setLogo] = useState<string | undefined>(restored?.logo);
  const [intro, setIntro] = useState(restored?.intro ?? saved?.intro ?? "");
  const [theme, setTheme] = useState<Catalog["theme"]>(restored?.theme ?? saved?.theme ?? "miel");
  const [ids, setIds] = useState(restored?.ids ?? saved?.products ?? []);
  const [notice, notify] = useState("");
  const [requests, setRequests] = useState(initial.requests);
  useEffect(() => {
    onRequests(groupRequests(requests).map(group => group.id));
  }, [requests, onRequests]);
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
  const [localError, setLocalError] = useState("");
  const [writing, setWriting] = useState(false);
  const user = storageOwner(session);
  const shop = data.shop.id;
  const pending = useRef<() => void>(() => {});
  const hasDraft = useRef(!!restored);
  useEffect(() => {
    if (!dirty && !hasDraft.current) {
      pending.current = () => {};
      setWriting(false);
      return;
    }
    let flushed = false;
    let active = true;
    setWriting(true);
    const flush = () => {
      if (flushed) return;
      flushed = true;
      const extra = Object.fromEntries(Object.entries(images).filter(([id]) => !saved?.images?.[id]));
      const copy = dirty ? { version: saved?.version ?? 0, draft, ids, theme, intro, slug, accent,
        logo, categories, closed, images: extra } : null;
      void storeDraft(user, shop, copy).then(() => {
        if (!active) return;
        hasDraft.current = dirty;
        setLocalError("");
      }).catch(() => {
        if (active) setLocalError("No se pudo actualizar el borrador en este teléfono. Revisa el espacio disponible antes de salir.");
      }).finally(() => { if (active) setWriting(false); });
    };
    pending.current = flush;
    const timer = setTimeout(flush, dirty ? 300 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [dirty, saved, user, shop, draft, ids, theme, intro, slug, accent, logo, categories, closed, images]);
  useEffect(() => () => pending.current(), []);
  useMovementDraft(writing || busy || !!localError);
  useEffect(() => {
    onEditing(busy || !!localError);
    return () => onEditing(false);
  }, [localError, busy, onEditing]);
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
  const products = useMemo(() => orderedChoices(data.products, ids), [data.products, ids]);
  const selectedFamilies = useMemo(() => {
    const selected = new Set(ids);
    return new Map(products.filter((p) => selected.has(p.id)).map((p) => [p.family, p]));
  }, [products, ids]);
  const sample = useMemo(() => products.slice(0, 3).map((p) => p.id), [products]);
  const sampling = !saved && !ids.length && sample.length > 0;
  const visible = useMemo(
    () =>
      expanded ? products.filter(p => p.id === expanded) : searchRows(products, search, p => p.name),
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
  const previous = position > 0 && !returnToReview ? steps[position - 1] : undefined;
  const next = returnToReview ? "review" : position >= 0 ? steps[position + 1] : undefined;
  const nextLabels: Partial<Record<Step, string>> = {
    design: "Siguiente · Diseño",
    products: "Siguiente · Productos",
    review: "Revisar página",
  };
  const live: LiveArea | undefined =
    section === "design" || section === "brand" || section === "sections" || section === "campaign"
      ? section
      : section === "products" && expanded
        ? "product"
        : undefined;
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
  const lead = input.ids.find(id => !draft.lines[id]?.hiddenPhoto &&
    (draft.lines[id]?.image || products.some(p => p.id === id && p.pictured)));
  const photoId = profile.cover || profile.mobileCover || (lead && draft.lines[lead]?.image);
  const [thumb, setThumb] = useState<{ id: string; uri: string }>();
  useEffect(() => {
    if (!lead || photoId || section !== "design" || thumb?.id === lead) return;
    let active = true;
    void api<{photo: string}>("business/products/" + lead + "/thumbnail", session)
      .then(r => { if (active) setThumb({ id: lead, uri: "data:image/jpeg;base64," + r.photo }); })
      .catch(() => {});
    return () => { active = false; };
  }, [lead, photoId, section, session, thumb]);
  const photo = photoId && images[photoId] ? "data:image/webp;base64," + images[photoId]
    : thumb && thumb.id === lead ? thumb.uri : undefined;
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
        <RequestInbox
          groups={groups}
          data={data}
          today={today}
          enabled={!!saved?.enabled}
          busy={busy}
          dirty={writing || !!localError}
          error={error}
          notice={notice}
          design={() => setTab("design")}
          refresh={() =>
            void send(async () => {
              notify("");
              const latest = await api<Inbox>("business/catalog", session);
              const known = new Set(groups.map((group) => group.id));
              const count = groupRequests(latest.requests).filter((group) => !known.has(group.id)).length;
              setRequests(latest.requests);
              notify(
                count === 1
                  ? "1 solicitud nueva"
                  : count
                    ? count + " solicitudes nuevas"
                    : "Bandeja actualizada",
              );
            })
          }
          call={(phone) =>
            void send(async () => {
              if (!/^\+?\d{7,15}$/.test(phone)) throw Error("Revisa el teléfono del cliente.");
              await Linking.openURL("tel:" + phone);
            })
          }
          archive={(item) =>
            confirm(
              "Rechazar producto",
              item.name +
                " verá que no aceptaste " +
                item.quantity +
                " × " +
                inquiryLabel(item, data.products) +
                ". Solo este producto saldrá de la bandeja." +
                (item.quote ? " Se conserva la cotización." : ""),
              async () => {
                await api("business/review", session, { id: item.id, action: "archive" });
                setRequests((prev) => prev.filter((i) => i.id !== item.id));
                notify("Producto rechazado");
                if (item.quote) archived(item.quote);
              },
            )
          }
          review={(items, together) =>
            void send(async () => {
              const first = items[0];
              if (!together || !first.cart) return quote(first);
              const { lines } = await api<{ lines: Workshop["quotes"] }>("business/sale-preview", session, {
                cart: first.cart,
              });
              if (
                lines.length !== items.length ||
                items.some(
                  (item) =>
                    !lines.some(
                      (q) =>
                        q.snapshot.product.id === item.product &&
                        q.snapshot.quantity === item.quantity &&
                        q.snapshot.sale === item.quantity * item.price,
                    ),
                )
              )
                throw Error("La solicitud cambió. Actualiza la bandeja antes de continuar.");
              open({
                kind: "sale",
                cart: first.cart,
                draft: { lines, request: { ...first, notes: orderNotes(items, data.products) } },
              });
            })
          }
        />
      ) : (
        <>
          {!!warning && !dirty && <Text style={s.small}>{warning}</Text>}
          {!!localError && <FormError text={localError} />}
          <StoreGuide
            writing={writing}
            failed={!!localError}
            mark={logoUri || (data.identity?.logo ? logoSource(undefined, data.identity.logo) : "")}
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
                    key={JSON.stringify([link, saved.version])}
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
              pinned={
                live && !fullscreen ? (
                  <LivePreview
                    {...input}
                    session={session}
                    images={images}
                    device={device}
                    setDevice={setDevice}
                    live={live}
                    sampling={sampling}
                    expand={() => startPreview("view")}
                  />
                ) : undefined
              }
              busy={busy}
              onClose={() => (expanded ? expand("") : show(returnToReview ? "review" : undefined))}
              footer={
                <View style={{ gap: 6 }}>
                  <FormError text={localError || error} />
                  {!live && (
                    <GhostButton
                      label={sampling ? "Vista previa con ejemplos" : "Vista previa privada"}
                      disabled={busy}
                      onPress={() => startPreview("view")}
                    />
                  )}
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
                    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                      {previous && (
                        <Tap
                          accessibilityRole="button"
                          accessibilityLabel={"Atrás · " + titles[previous]}
                          disabled={busy}
                          onPress={() => show(previous)}
                          style={{
                            width: 52,
                            height: 56,
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: radius.action,
                            backgroundColor: brand.surface,
                          }}
                        >
                          <Ionicons name="arrow-back" size={22} color={brand.forest} />
                        </Tap>
                      )}
                      <View style={{ flex: 1 }}>
                        <PrimaryButton
                          label={
                            returnToReview
                              ? "Volver a la revisión"
                              : (next && nextLabels[next]) || "Volver a mi página"
                          }
                          disabled={busy || (section === "products" && !ids.length)}
                          onPress={() => show(next)}
                        />
                      </View>
                    </View>
                  )}
                </View>
              }
            >
              {previous && review && (
                <GhostButton
                  disabled={busy}
                  label={"Atrás · " + titles[previous]}
                  onPress={() => show(previous)}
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
                      {!!ids.length && <GhostButton label="Sugerir portada y textos" onPress={() => assist(true)} />}
                      <ThemePicker
                        photo={photo}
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
                        <StoreColors busy={busy} accent={accent} select={setAccent} />
                        <StoreFonts
                          selected={draft.profile.titleFont ?? "auto"}
                          select={(titleFont) => change({ titleFont })}
                          busy={busy}
                        />
                        <CatalogField
                          label="Anuncio superior"
                          accessibilityLabel="Anuncio superior"
                          value={draft.profile.announcement ?? ""}
                          editable={!busy}
                          onChangeText={(announcement) => change({ announcement })}
                          maxLength={120}
                          placeholder="Envíos gratuitos los viernes"
                        />
                        <Field label="Datos y contacto">
                          <Segmented
                            options={[
                              { value: "top", label: "Tras la portada" },
                              { value: "bottom", label: "Al final" },
                            ]}
                            value={draft.profile.infoPosition ?? "top"}
                            onChange={(key) => change({ infoPosition: key as Profile["infoPosition"] })}
                          />
                        </Field>
                      </Details>
                    </Card>
                    <Card>
                      <Devices
                        device={device}
                        setDevice={setDevice}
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
                      {!!data.identity?.logo && !logoUri && (
                        <GhostButton label="Usar el logo de Mi negocio" onPress={() => {
                          change({ logoId: undefined });
                          setLogo(data.identity!.logo!);
                        }} />
                      )}
                      {!!data.identity && accent !== palette(data.identity.theme).color && (
                        <GhostButton label={"Usar el color de Mi negocio · " + palette(data.identity.theme).name}
                          onPress={() => setAccent(palette(data.identity?.theme).color)} />
                      )}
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
                      <CatalogField
                        label="Presentación"
                        accessibilityLabel="Presentación"
                        placeholder="Pan fresco cada mañana. Pide hoy para mañana."
                        editable={!busy}
                        value={intro}
                        onChangeText={setIntro}
                        multiline
                        maxLength={180}
                      />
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
                        <CatalogField
                          label="Dirección de tu tienda"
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
                    </Card>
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
                            Elige al menos un producto con receta. En «Editar ficha web» puedes cambiar la foto y el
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
                                <CatalogField
                                  label="Categoría opcional"
                                  editable={!busy}
                                  accessibilityLabel={"Categoría de " + p.name}
                                  maxLength={32}
                                  value={categories[p.id] ?? ""}
                                  onChangeText={(label) => setCategories({ ...categories, [p.id]: label })}
                                />
                                <CatalogField
                                  label="Ficha compartida · Opcional"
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
                                <Text style={s.small}>
                                  {matching
                                    ? matching +
                                      1 +
                                      " variantes en esta ficha. Cada una conserva su receta y su precio."
                                    : title
                                      ? "Usa este título en otro producto para que aparezcan juntos en la tienda."
                                      : "Agrupa tamaños o sabores bajo un mismo título. Déjalo vacío para vender este producto por separado."}
                                </Text>
                              </Details>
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
              label="Eliminar borrador privado"
              disabled={busy}
              onPress={() =>
                confirm("Eliminar borrador privado", "Se eliminarán los cambios de este teléfono. La página publicada queda igual.", async () => {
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
      {!section && tab !== "inbox" && <FormError text={error} />}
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
          {!target && (
            <CatalogPreview
              {...input}
              device={device}
              setDevice={setDevice}
              session={session}
              images={images}
              editing={mode === "edit"}
              edit={editTarget}
            />
          )}
          {!section && dirty && (
            <PrimaryButton
              label="Revisar para publicar"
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
          device={device}
          setDevice={setDevice}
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
      {assisting && (
        <StoreAssistant
          photo={photo}
          input={{ ...input, ids }}
          session={session}
          images={images}
          close={() => assist(false)}
          apply={(next) => {
            if (next.draft.profile.logoId !== draft.profile.logoId) setLogo(undefined);
            setDraft(next.draft);
            setIds(next.ids);
            setTheme(next.theme);
            setIntro(next.intro);
            setAccent(next.accent);
            assist(false);
          }}
        />
      )}
      {library && (
        <MediaLibrary
          key={JSON.stringify([session.sessionId, session.managedBusinessOwner, data.shop.id])}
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
