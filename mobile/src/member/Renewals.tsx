import { useCallback, useRef, useState } from "react";
import { Image, Text } from "react-native";
import { useFocusEffect } from "expo-router";
import { api, type Session } from "../api";
import { pickImage } from "../business/pickImage";
import { money } from "../business/model";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { FieldInput } from "../components/FieldInput";
import { Field, FormError, GhostButton, PrimaryButton } from "./finance/kit";
import { Card, Eyebrow, s } from "./ui";
import { showRenewal, renewalRequest, renewalStatus, type Renewal } from "./renewals";

export function Renewals({ session, home = false }: { session: Session; home?: boolean }) {
  const [data, set] = useState<{ plans: Renewal[]; today: string }>();
  const [failed, fail] = useState(false);
  const [revision, refresh] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      api<{ plans: Renewal[]; today: string }>("renewals", session)
        .then((result) => {
          if (live) {
            set(result);
            fail(false);
          }
        })
        .catch(() => {
          if (live) fail(true);
        });
      return () => {
        live = false;
      };
    }, [session, revision]),
  );
  if (failed)
    return home ? null : (
      <GhostButton label="Volver a consultar mis planes" onPress={() => refresh((r) => r + 1)} />
    );
  if (!data) return null;
  const plans = data.plans.filter((p) => !home || showRenewal(p));
  if (!plans.length) return null;
  return (
    <>
      <Eyebrow>{home ? "Renovaciones" : "Mis servicios"}</Eyebrow>
      {plans.map((p) => (
        <RenewalCard
          key={p.previous + String(p.pending)}
          item={p}
          today={data.today}
          session={session}
          reload={() => refresh((r) => r + 1)}
        />
      ))}
    </>
  );
}

function RenewalCard({
  item: p,
  today,
  session,
  reload,
}: {
  item: Renewal;
  today: string;
  session: Session;
  reload: () => void;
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
      sending.current = false;
    }
  }
  const terms = money(p.cents) + " por " + (p.months === 1 ? "un mes" : p.months + " meses");
  return (
    <Card>
      <Text style={s.label}>{p.title}</Text>
      {p.renewed && (
        <Text style={s.label} accessibilityLiveRegion="polite">
          Pago aprobado · Servicio renovado
        </Text>
      )}
      <Text style={s.text}>{renewalStatus(p, today)}</Text>
      {p.days > 7 && !p.paused && !p.pending && p.days <= (p.reminder ?? 7) && (
        <Text style={s.small}>Podrás enviar tu comprobante desde 7 días antes del vencimiento.</Text>
      )}
      {p.pending || sent ? (
        <>
          <Text style={s.label}>Comprobante en revisión</Text>
          <GhostButton label="Actualizar estado" onPress={reload} />
        </>
      ) : (
        !p.paused &&
        p.days <= 7 && (
          <>
            {p.reason && <FormError text={"Corrige el comprobante. " + p.reason} />}
            <Text style={s.label}>{terms}</Text>
            {!open ? (
              <GhostButton label="Ya pagué · Enviar comprobante" onPress={() => expand(true)} />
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
                        ". SOMA revisará el pago antes de renovar.",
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
