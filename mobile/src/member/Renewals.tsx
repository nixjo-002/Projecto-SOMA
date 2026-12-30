import { useLocalSearchParams } from "expo-router";
import { ReminderSettings } from "./ReminderSettings";
import { canScheduleServices } from "./reminders";
import { WebOption } from "../components/WebOption";
import { useRef, useState } from "react";
import { Image, Text } from "react-native";
import { ServiceStore, StoreEntry, Welcome } from "./ServiceStore";
import { storePlans, firstSteps } from "./storeModel";
import { usePanel } from "./MemberPanel";
import { api, type Session } from "../api";
import { pickImage } from "../business/pickImage";
import { money } from "../business/model";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { FieldInput } from "../components/FieldInput";
import { Sheet, Field, FormError, GhostButton, PrimaryButton } from "./finance/kit";
import { Card, Hero, Eyebrow, s } from "./ui";
import { canSubmit, showRenewal, renewalRequest, renewalStatus, type Renewal } from "./renewals";

const price = (p: Renewal) => money(p.cents) + " por " + (p.months === 1 ? "un mes" : p.months + " meses");

export function Renewals({ session, home = false }: { session: Session; home?: boolean }) {
  const {
    services: { data, failed, reload },
  } = usePanel();
  const [browse, show] = useState(false);
  const [preview, select] = useState("");
  const [choice, choose] = useState("");
  const [busy, lock] = useState(false);
  const { service } = useLocalSearchParams<{service?:string}>();
  const focused = !home && service;
  if (failed) return home ? null : <GhostButton label="Volver a consultar mis planes" onPress={reload} />;
  if (!data) return null;
  const offers = data.offers ?? [];
  const plans = [...data.plans, ...offers.filter((p) => p.pending || p.reason)].filter(
    (p) => !home || showRenewal(p),
  );
  if (focused) plans.sort((a,b)=>Number(b.plan===focused)-Number(a.plan===focused));
  const available = storePlans(offers);
  const current = available.find((p) => p.plan === choice);
  function close() {
    choose("");
    select("");
    show(false);
    lock(false);
  }
  function checkout(p: Renewal) {
    select(p.plan);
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
      {!home && canScheduleServices && data.plans.length > 0 && (
        <ReminderSettings user={session.user.id} groups={[]} offline={false} plans={data.plans} />
      )}
      {!home && available.length > 0 && <StoreEntry open={() => show(true)} />}
      {browse && (
        <Sheet
          visible
          fullHeight
          title={
            current ? "Contratar plan" : preview === "compare" ? "Comparar planes" : "Tienda de servicios"
          }
          subtitle={current ? "Pago y activación" : undefined}
          busy={busy}
          onClose={close}
          pageKey={choice ? "pay" : preview === "compare" ? "compare" : "browse"}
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
              <GhostButton label="Volver al plan" disabled={busy} onPress={() => choose("")} />
            </>
          ) : (
            <ServiceStore plans={available} selected={preview} select={select} checkout={checkout} />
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
  async function send(web?: object) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusy?.(true);
    fail("");
    try {
      await api("renewals", session, web ?? renewalRequest(p, reference, proof));
      if (!web) mark(true);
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
          {!!p.promo && p.promoEnd && (
            <Text style={s.heroText}>
              Ahorra {money(p.promo)} hasta el {p.promoEnd.split("-").reverse().join("/")}. Renovación a
              precio regular de {money(p.cents + p.promo)}.
            </Text>
          )}
        </Hero>
      ) : (
        <Text style={s.label}>{p.title}</Text>
      )}
      {firstSteps(p) ? (
        <Welcome plan={p} name={session.user.nickname || session.user.firstName} />
      ) : (
        p.renewed && (
          <Text style={s.label} accessibilityLiveRegion="polite">
            Pago aprobado · Servicio activo
          </Text>
        )
      )}

      {(!p.pending || !first) && <Text style={s.text}>{renewalStatus(p, today)}</Text>}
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
      {!first && p.days > 7 && !p.paused && !p.pending && p.days <= (p.reminder ?? 7) && (
        <Text style={s.small}>Podrás enviar tu comprobante desde 7 días antes del vencimiento.</Text>
      )}
      {p.webUntil && p.webUntil > today && (
        <Text style={s.label}>
          Web se ocultará el {p.webUntil.split("-").reverse().join("/")}. Gestión continúa.
        </Text>
      )}
      {p.webQuote && !p.pending && !sent && !open && (
        <>
          {p.reason && p.upgradeEnd && <FormError text={"Comprobante de Web · " + p.reason} />}
          <WebOption
            quote={p.webQuote}
            previous={p.previous}
            busy={busy}
            instructions={p.instructions}
            instructionRevision={p.instructionRevision}
            confirm={(title, message, body, danger) =>
              show({
                title,
                message,
                tone: danger ? "danger" : "forest",
                actions: [
                  { label: "Volver", tone: "cancel" },
                  { label: "Confirmar", tone: danger ? "danger" : "primary", onPress: () => void send(body) },
                ],
              })
            }
          />
        </>
      )}
      {!open && <FormError text={error} />}
      {p.pending || sent ? (
        <>
          <Text style={s.label}>
            {p.upgradeEnd
              ? "Web en revisión · " +
                money(p.cents) +
                " hasta el " +
                p.upgradeEnd.split("-").reverse().join("/")
              : "Comprobante en revisión · " + terms}
          </Text>
          <GhostButton label="Actualizar estado" onPress={reload} />
        </>
      ) : (
        canSubmit(p) && (
          <>
            {p.reason && !p.upgradeEnd && <FormError text={"Corrige el comprobante. " + p.reason} />}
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
