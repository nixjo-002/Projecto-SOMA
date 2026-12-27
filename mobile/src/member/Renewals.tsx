import { useCallback, useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { useFocusEffect } from "expo-router";
import { api, type Session } from "../api";
import { pickImage } from "../business/pickImage";
import { money } from "../business/model";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { FieldInput } from "../components/FieldInput";
import { Sheet, Field, FormError, GhostButton, PrimaryButton } from "./finance/kit";
import { Card, Hero, Eyebrow, s } from "./ui";
import { canSubmit, benefits, showRenewal, renewalRequest, renewalStatus, type Renewal } from "./renewals";

type Catalog = { plans: Renewal[]; offers?: Renewal[]; today: string };
const price = (p: Renewal) => money(p.cents) + " por " + (p.months === 1 ? "un mes" : p.months + " meses");

export function Renewals({ session, home = false }: { session: Session; home?: boolean }) {
  const [data, set] = useState<Catalog>();
  const [failed, fail] = useState(false);
  const [browse, show] = useState(false);
  const [choice, choose] = useState("");
  const [busy, lock] = useState(false);
  const generation = useRef(0);
  const reload = useCallback(() => {
    const request = ++generation.current;
    api<Catalog>("renewals", session)
      .then((result) => {
        if (request === generation.current) {
          set(result);
          fail(false);
        }
      })
      .catch(() => {
        if (request === generation.current) fail(true);
      });
  }, [session]);
  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        generation.current++;
      };
    }, [reload]),
  );
  if (failed) return home ? null : <GhostButton label="Volver a consultar mis planes" onPress={reload} />;
  if (!data) return null;
  const offers = data.offers ?? [];
  const plans = [...data.plans, ...offers.filter((p) => p.pending || p.reason)].filter(
    (p) => !home || showRenewal(p),
  );
  const available = offers.filter((p) => !p.pending);
  const current = available.find((p) => p.plan === choice);
  function close() {
    choose("");
    show(false);
    lock(false);
  }
  function checkout(p: Renewal) {
    choose(p.plan);
    show(true);
  }
  if (!plans.length && (home || !available.length)) return null;
  return (
    <>
      <Eyebrow>Mis servicios</Eyebrow>
      {plans.map((p) =>
        p.previous === "0" && !p.pending ? (
          <Card key={p.plan}>
            <Text style={s.label}>{p.title}</Text>
            <FormError text={"Corrige tu comprobante. " + p.reason} />
            <GhostButton label="Corregir envío" onPress={() => checkout(p)} />
          </Card>
        ) : (
          <RenewalCard
            key={p.plan + p.previous + String(p.pending) + p.revision}
            item={p}
            today={data.today}
            session={session}
            reload={reload}
          />
        ),
      )}
      {!home && available.length > 0 && (
        <Card>
          <Text style={s.title}>Planes de SOMA</Text>
          <Text style={s.text}>Compara funciones, precios y duración antes de elegir.</Text>
          <PrimaryButton label="Explorar planes" onPress={() => show(true)} />
        </Card>
      )}
      {browse && (
        <Sheet
          visible
          title={current ? "Contratar plan" : "Planes de SOMA"}
          subtitle={current ? "Pago y activación" : "Elige el servicio que necesitas"}
          busy={busy}
          onClose={close}
          pageKey={choice}
        >
          {current ? (
            <>
              <RenewalCard
                key={current.plan + current.revision + "-" + current.instructionRevision}
                item={current}
                today={data.today}
                session={session}
                reload={() => {
                  close();
                  reload();
                }}
                onBusy={lock}
              />
              <GhostButton label="Volver a los planes" disabled={busy} onPress={() => choose("")} />
            </>
          ) : (
            <>
              {available.map((p) => (
                <Tap
                  key={p.plan}
                  accessibilityRole="button"
                  accessibilityHint="Ver las condiciones y cómo pagar"
                  onPress={() => checkout(p)}
                  style={{ gap: 9, paddingVertical: 6 }}
                >
                  <View style={s.row}>
                    <Ionicons
                      name={
                        p.plan === "personal"
                          ? "wallet-outline"
                          : p.plan === "business"
                            ? "storefront-outline"
                            : "globe-outline"
                      }
                      size={24}
                      color={brand.forest}
                    />
                    <Text style={[s.title, { flex: 1 }]}>{p.title}</Text>
                    <Ionicons name="chevron-forward" size={18} color={brand.muted} />
                  </View>
                  <Text style={s.text}>{benefits(p.plan)}</Text>
                  <Text style={[s.label, { color: brand.forest }]}>{price(p)}</Text>
                  <View style={s.divider} />
                </Tap>
              ))}
              <Text style={s.small}>
                La administración de grupos se cobra al grupo según su configuración.
              </Text>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

function RenewalCard({
  item: p,
  today,
  session,
  reload,
  onBusy,
}: {
  item: Renewal;
  today: string;
  session: Session;
  reload: () => void;
  onBusy?: (busy: boolean) => void;
}) {
  const [open, expand] = useState(false);
  const [reference, change] = useState("");
  const [proof, attach] = useState("");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, mark] = useState(false);
  const sending = useRef(false);
  async function send() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusy?.(true);
    fail("");
    try {
      await api("renewals", session, renewalRequest(p, reference, proof));
      mark(true);
      attach("");
      reload();
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo enviar. Revisa el estado del plan.");
    } finally {
      setBusy(false);
      onBusy?.(false);
      sending.current = false;
    }
  }
  const terms = price(p);
  const first = p.previous === "0";
  return (
    <Card>
      {first && !p.pending ? (
        <Hero>
          <Eyebrow light>{p.title}</Eyebrow>
          <Text style={s.heroTitle}>{terms}</Text>
        </Hero>
      ) : (
        <Text style={s.label}>{p.title}</Text>
      )}
      {p.renewed && (
        <Text style={s.label} accessibilityLiveRegion="polite">
          Pago aprobado · Servicio activo
        </Text>
      )}

      <Text style={s.text}>{renewalStatus(p, today)}</Text>
      {first && !p.pending && (
        <>
          <Text style={s.small}>
            El acceso vencerá al terminar el período.{" "}
            {p.grace ? "Tendrás " + p.grace + " días de gracia." : "Sin días de gracia."}
          </Text>
          {p.plan === "business" && (
            <Text style={s.label}>
              Si ya tienes un catálogo público, dejará de estar disponible al activar este plan.
            </Text>
          )}
          {!canSubmit(p) && (
            <Text style={s.text}>
              La contratación está en pausa. Espera a que SOMA publique las instrucciones de pago.
            </Text>
          )}
        </>
      )}
      {p.days > 7 && !p.paused && !p.pending && p.days <= (p.reminder ?? 7) && (
        <Text style={s.small}>Podrás enviar tu comprobante desde 7 días antes del vencimiento.</Text>
      )}
      {p.pending || sent ? (
        <>
          <Text style={s.label}>Comprobante en revisión · {terms}</Text>
          <GhostButton label="Actualizar estado" onPress={reload} />
        </>
      ) : (
        canSubmit(p) && (
          <>
            {p.reason && <FormError text={"Corrige el comprobante. " + p.reason} />}
            {!first && <Text style={s.label}>{terms}</Text>}
            {!!p.instructions && (
              <>
                <Eyebrow>Cómo pagar</Eyebrow>
                <Text selectable style={s.text}>
                  {p.instructions}
                </Text>
              </>
            )}
            {!open ? (
              <PrimaryButton label="Ya pagué · Enviar comprobante" onPress={() => expand(true)} />
            ) : (
              <>
                <Text style={s.small}>
                  Adjunta una imagen donde se vean la fecha, el importe y la referencia. Oculta los datos que
                  no sean necesarios.
                </Text>
                <Field label="Referencia del pago">
                  <FieldInput
                    accessibilityLabel="Referencia del pago"
                    value={reference}
                    maxLength={100}
                    onChangeText={change}
                    editable={!busy}
                  />
                </Field>
                {!!proof && (
                  <Image
                    accessibilityLabel="Comprobante elegido"
                    style={{ width: "100%", height: 160 }}
                    resizeMode="contain"
                    source={{ uri: "data:image/jpeg;base64," + proof }}
                  />
                )}
                <GhostButton
                  label={proof ? "Cambiar imagen" : "Elegir comprobante"}
                  disabled={busy}
                  onPress={async () => {
                    try {
                      fail("");
                      const image = await pickImage("proof");
                      if (image) attach(image);
                    } catch (e) {
                      fail(e instanceof Error ? e.message : "No se pudo abrir la imagen.");
                    }
                  }}
                />
                <FormError text={error} />
                <PrimaryButton
                  disabled={!proof || !reference.trim()}
                  busy={busy}
                  label="Revisar envío"
                  onPress={() =>
                    show({
                      title: "Enviar comprobante",
                      message:
                        p.title +
                        " · " +
                        terms +
                        ". Referencia " +
                        reference.trim() +
                        (first
                          ? ". SOMA revisará el pago antes de activar la suscripción."
                          : ". SOMA revisará el pago antes de renovar."),
                      actions: [
                        { label: "Volver", tone: "cancel" },
                        { label: "Enviar", onPress: () => void send() },
                      ],
                    })
                  }
                />
                <GhostButton
                  disabled={busy}
                  label="Cancelar"
                  onPress={() => {
                    expand(false);
                    attach("");
                    change("");
                    fail("");
                  }}
                />
              </>
            )}
          </>
        )
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Card>
  );
}
