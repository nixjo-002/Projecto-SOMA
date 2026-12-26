import { ItemAction } from "./ItemAction";
import { BusinessInput } from "./BusinessInput";
import { useEffect, useState } from "react";
import * as Picker from "expo-image-picker";
import { todayEcuador } from "../member/finance/input";
import { ActivityIndicator, Image, View, Linking, Text } from "react-native";
import { api, apiOrigin, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, s } from "../member/ui";
import {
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
import { groupRequests, choices, toggleProduct, type Catalog, type Inquiry, type Inbox } from "./catalog";

type Props = {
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
function Editor({ session, data, open, initial, onEditing }: Props & { initial: Inbox }) {
  const [saved, setSaved] = useState(initial.catalog);
  const today = todayEcuador();
  const [day, pickDay] = useState(today);
  const [closed, setClosed] = useState(saved?.closed ?? []);
  const [accent, setAccent] = useState(saved?.accent ?? "");
  const [categories, setCategories] = useState<Record<string, string>>(saved?.categories ?? {});
  const [logo, setLogo] = useState<string>();
  const [intro, setIntro] = useState(saved?.intro ?? "");
  const [theme, setTheme] = useState<Catalog["theme"]>(saved?.theme ?? "miel");
  const [ids, setIds] = useState(saved?.products ?? []);
  const [requests, setRequests] = useState(initial.requests);
  const [tab, setTab] = useState<"design" | "inbox">(requests.length ? "inbox" : "design");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [error, setError] = useState("");
  const groups = groupRequests(requests);
  const dirty =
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
  const link = apiOrigin + "/catalogo/" + saved?.code;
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
  async function pickLogo() {
    const result = await Picker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.65,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled) return;
    const image = result.assets[0].base64;
    if (!image || image.length > 900000)
      throw Error("Recorta el logotipo o elige una imagen de hasta 675 kB.");
    setLogo(image);
  }
  function save(enabled: boolean) {
    const title = enabled
      ? saved?.enabled
        ? "Actualizar catálogo"
        : "Activar catálogo local"
      : "Pausar catálogo";
    confirm(
      title,
      enabled
        ? "Se mostrarán el nombre del negocio y los precios, nombres y fotos de los productos seleccionados en la web local."
        : "El enlace dejará de aceptar solicitudes. Se conservarán las solicitudes recibidas.",
      async () => {
        const result = await api<Catalog>("business/catalog", session, {
          intro: enabled ? intro : (saved?.intro ?? ""),
          theme: enabled ? theme : (saved?.theme ?? theme),
          enabled,
          products: enabled ? ids : (saved?.products ?? []),
          accent: enabled ? accent : saved?.accent,
          logo: enabled ? logo : undefined,
          categories: (enabled ? ids : (saved?.products ?? [])).map((product) => ({
            product,
            label: (enabled ? categories : saved?.categories)?.[product] ?? "",
          })),
          closed: enabled ? closed.filter((d) => d >= today) : saved?.closed,
          version: saved?.version ?? 0,
        });
        setSaved(result);
        if (enabled) {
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
  const products = choices(data.products, ids);
  return (
    <>
      <Segmented
        adaptive
        value={tab}
        options={[
          { value: "design", label: "Catálogo web" },
          { value: "inbox", label: "Solicitudes · " + groups.length },
        ]}
        onChange={setTab}
      />
      {tab === "inbox" ? (
        <>
          <Text style={s.small}>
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
            return (
              <Card key={id}>
                <Eyebrow>Entrega solicitada · {when(first.delivery)}</Eyebrow>
                <Text style={s.title}>{first.name}</Text>
                <Text selectable style={s.text}>
                  {first.phone}
                </Text>
                {!!first.notes && <Text style={s.text}>{first.notes}</Text>}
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
                          open({ kind: "sale", cart: first.cart!, draft: { lines, request: first } });
                        })
                      }
                    />
                    <Text style={s.small}>
                      Puedes gestionar una sola entrega o tramitar cada producto por separado.
                    </Text>
                  </>
                )}
                {items.map((r) => {
                  const name = data.products.find((p) => p.id === r.product)?.name ?? "Producto";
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
                <GhostButton label="Pausar catálogo" disabled={busy} onPress={() => save(false)} />
              </>
            ) : (
              <Text style={s.text}>
                Elige los productos que podrán solicitar tus clientes. Este enlace solo funciona en el entorno
                de pruebas.
              </Text>
            )}
          </Card>
          <Card>
            <Eyebrow>Plantilla</Eyebrow>
            <Segmented
              adaptive
              value={theme}
              options={[
                { value: "miel", label: "Miel" },
                { value: "bosque", label: "Bosque" },
              ]}
              onChange={setTheme}
            />
            <Card style={{ backgroundColor: accent || (theme === "miel" ? "#482617" : "#14362d") }}>
              {!!(logo ?? saved?.logo) && (
                <Image
                  accessibilityLabel="Logotipo"
                  style={{ width: 72, height: 72, borderRadius: 14, backgroundColor: "white" }}
                  source={{
                    uri: "data:image/" + (logo ? "jpeg" : "webp") + ";base64," + (logo ?? saved?.logo),
                  }}
                />
              )}
              <Eyebrow light>{theme === "miel" ? "Miel · Tarjetas" : "Bosque · Lista compacta"}</Eyebrow>
              <Text style={[s.title, { color: "white" }]}>{data.shop.name}</Text>
              <Text style={s.heroText}>{intro || "Elige tu producto y solicita una fecha de entrega."}</Text>
            </Card>
            <Field label="Color principal">
              <Chips
                items={[
                  { key: "", label: "De plantilla" },
                  { key: "#1E4D2B", label: "Verde" },
                  { key: "#903D22", label: "Terracota" },
                  { key: "#283C70", label: "Azul" },
                  { key: "#79345F", label: "Ciruela" },
                ]}
                selected={accent}
                onPick={setAccent}
              />
            </Field>
            <GhostButton
              disabled={busy}
              label={(logo ?? saved?.logo) ? "Cambiar logotipo" : "Agregar logotipo"}
              onPress={() => void send(pickLogo)}
            />
            {!!(logo ?? saved?.logo) && (
              <GhostButton label="Quitar logotipo" disabled={busy} onPress={() => setLogo("")} />
            )}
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
            <Eyebrow>Fechas sin entrega</Eyebrow>
            <Text style={s.small}>
              Bloquea días completos para nuevas solicitudes web. Los pedidos acordados se conservan.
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
          <Text style={s.label}>Productos seleccionados · {ids.length} de 30</Text>
          <Text style={s.small}>
            Solo productos con receta. Elige en el orden que prefieras. Una versión nueva sustituye a la
            anterior solo al seleccionarla y guardar.
          </Text>
          {products.map((p) => (
            <Card key={p.id}>
              <Eyebrow>
                Versión {p.revision} · {p.pictured ? "Con foto" : "Sin foto"}
              </Eyebrow>
              <Text style={s.label}>
                {p.name} · {money(p.price)}
              </Text>
              {ids.includes(p.id) && (
                <Field label="Categoría opcional">
                  <BusinessInput
                    editable={!busy}
                    accessibilityLabel={"Categoría de " + p.name}
                    maxLength={32}
                    value={categories[p.id] ?? ""}
                    onChangeText={(label) => setCategories({ ...categories, [p.id]: label })}
                  />
                </Field>
              )}
              <GhostButton
                label={ids.includes(p.id) ? "Quitar del catálogo" : "Incluir producto"}
                disabled={busy}
                onPress={() => setIds(toggleProduct(data.products, ids, p))}
              />
            </Card>
          ))}
          <PrimaryButton
            label={saved?.enabled ? "Guardar cambios" : "Activar catálogo local"}
            disabled={!ids.length || ids.length > 30 || (!!saved?.enabled && !dirty)}
            busy={busy}
            onPress={() => save(true)}
          />
          {dirty && (
            <GhostButton
              label="Descartar cambios"
              disabled={busy}
              onPress={() =>
                confirm("Descartar cambios", "Se recuperará el último diseño guardado.", async () => {
                  setIds(saved?.products ?? []);
                  setAccent(saved?.accent ?? "");
                  setLogo(undefined);
                  setClosed(saved?.closed ?? []);
                  setCategories(saved?.categories ?? {});
                  setTheme(saved?.theme ?? "miel");
                  setIntro(saved?.intro ?? "");
                })
              }
            />
          )}
        </>
      )}
      <FormError text={error} />
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
