import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Text } from "react-native";
import { api, apiOrigin, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, s } from "../member/ui";
import { Field, FormError, GhostButton, PrimaryButton, Segmented, TextBox } from "../member/finance/kit";
import { useMovementDraft } from "../updateAccess";
import { money, type Workshop } from "./model";
import { when } from "./orders";
import type { Task } from "./OrderSheet";
import { choices, toggleProduct, type Catalog, type Inquiry, type Inbox } from "./catalog";

type Props = { session: Session; data: Workshop; open: (task: Task) => void };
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
function Editor({ session, data, open, initial }: Props & { initial: Inbox }) {
  const [saved, setSaved] = useState(initial.catalog);
  const [intro, setIntro] = useState(saved?.intro ?? "");
  const [theme, setTheme] = useState<Catalog["theme"]>(saved?.theme ?? "miel");
  const [ids, setIds] = useState(saved?.products ?? []);
  const [requests, setRequests] = useState(initial.requests);
  const [tab, setTab] = useState<"design" | "inbox">(requests.length ? "inbox" : "design");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [error, setError] = useState("");
  const dirty =
    intro !== (saved?.intro ?? "") ||
    theme !== (saved?.theme ?? "miel") ||
    ids.join() !== (saved?.products ?? []).join();
  useMovementDraft(dirty || busy);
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
          version: saved?.version ?? 0,
        });
        setSaved(result);
        if (enabled) setIntro(result.intro);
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
        value={tab}
        options={[
          { value: "design", label: "Catálogo web" },
          { value: "inbox", label: "Solicitudes · " + requests.length },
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
          {requests.map((r) => (
            <Card key={r.id}>
              <Eyebrow>Entrega solicitada · {when(r.delivery)}</Eyebrow>
              <Text style={s.title}>{r.name}</Text>
              <Text selectable style={s.text}>
                {r.phone}
              </Text>
              <Text style={s.label}>
                {r.quantity} × {data.products.find((p) => p.id === r.product)?.name} ·{" "}
                {money(r.quantity * r.price)}
              </Text>
              {!!r.notes && <Text style={s.text}>{r.notes}</Text>}
              <PrimaryButton
                label={r.quote ? "Retomar pedido" : "Cotizar y revisar"}
                busy={busy}
                disabled={dirty}
                onPress={() => void send(() => quote(r))}
              />
              {dirty && (
                <Text style={s.small}>Guarda o descarta tus cambios de diseño antes de abrir el pedido.</Text>
              )}
              <GhostButton
                label="Archivar solicitud"
                disabled={busy}
                onPress={() =>
                  confirm(
                    "Archivar solicitud",
                    "Se retirará de la bandeja sin crear un pedido. Las cotizaciones guardadas se conservan.",
                    async () => {
                      await api("business/review", session, { id: r.id, action: "archive" });
                      setRequests(requests.filter((i) => i.id !== r.id));
                    },
                  )
                }
              />
            </Card>
          ))}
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
              value={theme}
              options={[
                { value: "miel", label: "Miel" },
                { value: "bosque", label: "Bosque" },
              ]}
              onChange={setTheme}
            />
            <Card style={{ backgroundColor: theme === "miel" ? "#482617" : "#14362d" }}>
              <Eyebrow light>{theme === "miel" ? "Miel · Tarjetas" : "Bosque · Lista compacta"}</Eyebrow>
              <Text style={[s.title, { color: "white" }]}>{data.shop.name}</Text>
              <Text style={s.heroText}>{intro || "Elige tu producto y solicita una fecha de entrega."}</Text>
            </Card>
            <Field label="Presentación">
              <TextBox
                accessibilityLabel="Presentación"
                editable={!busy}
                value={intro}
                onChangeText={setIntro}
                multiline
                maxLength={180}
              />
            </Field>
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
              onPress={() => {
                setIds(saved?.products ?? []);
                setTheme(saved?.theme ?? "miel");
                setIntro(saved?.intro ?? "");
              }}
            />
          )}
        </>
      )}
      <FormError text={error} />
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
