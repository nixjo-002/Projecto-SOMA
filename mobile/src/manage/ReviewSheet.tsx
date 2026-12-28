import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { AmountRow } from "./PaymentBreakdown";
import { SomaMascot } from "../components/SomaMascot";
import { adminFeedback } from "./adminFeedback";
import { ReceiptPreview } from "./ReceiptPreview";
import { LoanAdjustment } from "./LoanAdjustment";
import { ManualPayment } from "./ManualPayment";
import { useEffect, useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { api, ApiError, type Session } from "../api";
import { brand, display } from "../brand";
import { Sheet, PrimaryButton, GhostButton, TextBox, Field, FormError, Note } from "../member/finance/kit";
import { money, periodName, plural } from "../member/format";

export type Receipt = { avatar?: string | null; id: string; member: string; name: string; amount: number | null };
export type Loan = { avatar?: string | null; id: string; name: string; amount: number; months: number };
export type Preview = {
  maxAmount: number;
  maxTerm: number;
  available: number;
  rate: number;
  interest: number;
  total: number;
  reason: string | null;
  eligible: boolean;
  rows: { period: string; total: number }[];
};
const labels = {
  approve: "Aprobar préstamo",
  reject: "Rechazar solicitud",
  apply: "Registrar pago",
  dismiss: "Descartar con motivo",
  mistake: "No es un comprobante",
};
type Action = keyof typeof labels;
const sample: Preview = {
  maxAmount: 0,
  maxTerm: 12,
  available: 1420,
  rate: 5,
  interest: 45,
  total: 345,
  eligible: true,
  reason: "Compra de materiales",
  rows: ["01", "02", "03"].map((m) => ({ period: "2027-" + m, total: 115 })),
};
function ReviewOption({ icon, label, hint, onPress }: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={s.option}>
      <Ionicons name={icon} size={21} color={brand.forest} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.strong}>{label}</Text>
        {hint && <Text style={s.caption}>{hint}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={brand.muted} />
    </Tap>
  );
}

export function ReviewSheet({
  items,
  session,
  slug,
  onClose,
  onManual,
  onDone,
  onSessionEnd,
}: {
  items: (Receipt | Loan)[];
  session?: Session;
  slug?: string;
  onClose: () => void;
  onManual: (item: Receipt | Loan) => void;
  onDone: (id: string, message: string) => void;
  onSessionEnd?: () => void;
}) {
  const [index, select] = useState(0);
  const item = items[index];
  const receipt = "member" in item;
  const base = `manage/groups/${slug}/review/${item.id}/`;
  const [preview, setPreview] = useState<Preview | null>(session ? null : sample);
  const [action, choose] = useState<Action | null>(null);
  const [reason, write] = useState("");
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [imageReady, loaded] = useState(false);
  const [end] = useState(() => onSessionEnd);
  useEffect(() => {
    if (!session || receipt) return;
    let active = true;
    api<Preview>(base + "loan", session)
      .then((v) => {
        if (active) setPreview(v);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end?.();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, base, receipt, end]);
  const negative = action === "reject" || action === "dismiss";
  const start = (a: Action | null) => {
    loaded(false);
    choose(a);
    write("");
    fail("");
  };
  const submit = async () => {
    if (!action || lock.current || (negative && reason.trim().length < 3)) return;
    lock.current = true;
    setBusy(true);
    fail("");
    try {
      if (session) {
        const result = await api<{ done: boolean }>(base + action, session, {
          amount: item.amount,
          reason: reason.trim(),
          ...(receipt
            ? { member: item.member }
            : {
                months: item.months,
                rate: preview?.rate,
                available: preview?.available,
                first: preview?.rows[0]?.period,
              }),
        });
        if (!result.done) {
          choose(null);
          fail(
            action === "apply"
              ? "SOMA no confirmó el registro. Revisa la distribución manualmente."
              : "Actualiza los pendientes para comprobar el estado.",
          );
          return;
        }
        if (action === "apply" || action === "approve") adminFeedback(action);
      }
      onDone(
        item.id,
        (session ? "" : "Simulación · ") +
          {
            approve: "Préstamo aprobado",
            reject: "Solicitud rechazada",
            apply: "Pago registrado",
            dismiss: "Comprobante descartado",
            mistake: "Retirado sin avisar al socio",
          }[action],
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end?.();
      else {
        choose(null);
        fail(
          e instanceof ApiError && e.status
            ? e.message
            : "No se confirmó la operación. Actualiza la bandeja antes de volver a intentarlo.",
        );
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const [manual, assign] = useState(false);
  const [editing, edit] = useState(false);
  if (editing && !receipt && preview)
    return (
      <LoanAdjustment
        loan={item}
        original={preview}
        session={session}
        base={base}
        close={() => edit(false)}
        onSessionEnd={onSessionEnd}
        done={() => onDone(item.id, (session ? "" : "Simulación · ") + "Préstamo aprobado con cambios")}
      />
    );
  if (manual && receipt)
    return (
      <ManualPayment
        session={session}
        slug={slug}
        member={item.member}
        initial={item.id}
        onAdvanced={session ? () => onManual(item) : undefined}
        onClose={() => assign(false)}
        onSessionEnd={onSessionEnd}
        onDone={(id) => onDone(id ?? item.id, (session ? "" : "Simulación · ") + "Pago registrado")}
        demo={
          session
            ? undefined
            : {
                name: item.name,
                today: "2027-02-15",
                receipts: [
                  {
                    id: item.id,
                    amount: item.amount === null ? null : Math.round(item.amount * 100),
                    bank: "Ejemplo",
                    reference: "DEMO-00" + item.id,
                  },
                ],
                lines: [
                  { id: "a", label: "Cuota mensual", day: "2027-01-15", period: "2027-01", base: 2000, fine: 100 },
                  { id: "b", label: "Agasajo", day: "2027-01-15", period: "2027-01", base: 500, fine: 0 },
                  {
                    id: "c",
                    label: "Capital préstamo",
                    day: "2027-02-15",
                    period: "2027-02",
                    base: 3000,
                    fine: 0,
                  },
                  { id: "d", label: "Cuota mensual", day: "2027-03-15", period: "2027-03", base: 2000, fine: 0 },
                ],
              }
        }
      />
    );
  const amount = item.amount === null ? "Monto por verificar" : money(item.amount);
  return (
    <Sheet
      visible
      busy={busy}
      title={action ? labels[action] : receipt ? "Revisar comprobante" : "Revisar préstamo"}
      subtitle={(session ? "" : "Demostración · ") + item.name}
      onClose={onClose}
    >
      <View style={s.card}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[s.value, {flex:1}]}>{amount}</Text>
          {!action && !error && <SomaMascot pose={receipt ? "review" : "notebook"} size={56} />}
        </View>
        <Text style={s.text}>
          {receipt ? `Comprobante ${index + 1} de ${items.length}` : plural(item.months, "mes", "meses")}
        </Text>
        {!receipt && preview && (
          <>
            <AmountRow label="Disponible en caja" value={money(preview.available)} />
            <AmountRow label="Interés mensual" value={`${preview.rate}%`} />
            <AmountRow label="Intereses" value={money(preview.interest)} />
            <AmountRow label="Total a devolver" value={money(preview.total)} total />
          </>
        )}
      </View>
      {action ? (
        <>
          <Note>
            {!session
              ? "Solo se modificará esta demostración."
              : action === "apply"
                ? "SOMA comprobará el reparto del pago, incluidos los dependientes vinculados. Si coincide, se registrará el pago."
                : action === "mistake"
                  ? "Se quitará de pendientes sin avisar al socio ni registrar dinero. Quedará constancia interna."
                : action === "dismiss"
                  ? "Si el socio espera una respuesta, recibirá el motivo por WhatsApp. No se registrará dinero."
                  : action === "approve"
                    ? "Se creará el préstamo y se enviará el plan de pago al socio."
                    : "El socio recibirá el motivo del rechazo."}
          </Note>
          {negative && (
            <Field label={receipt ? "Motivo del descarte" : "Motivo del rechazo"}>
              <TextBox
                editable={!busy}
                value={reason}
                onChangeText={write}
                maxLength={255}
                multiline
                placeholder="Escribe el motivo"
              />
            </Field>
          )}
          <PrimaryButton
            label={!session ? "Confirmar simulación" : action === "mistake" ? "Retirar sin notificar" : labels[action]}
            busy={busy}
            disabled={busy || (negative && reason.trim().length < 3)}
            tone={negative || action === "mistake" ? "danger" : "forest"}
            onPress={submit}
          />
          <GhostButton label="Volver a revisar" disabled={busy} onPress={() => start(null)} />
        </>
      ) : (
        <>
          {receipt ? (
            <>
              {session ? (
                <ReceiptPreview key={item.id} session={session} path={base + "image"} onReady={loaded} />
              ) : (
                <View style={s.card}>
                  <Text style={s.strong}>Transferencia de ejemplo</Text>
                  <Text style={s.text}>Destino · Ahorro Los Cedros</Text>
                  <Text style={s.text}>Referencia · DEMO-00{item.id}</Text>
                  <Text style={s.value}>{item.amount === null ? "Ilegible" : amount}</Text>
                </View>
              )}
              {items.length > 1 && (
                <GhostButton
                  label="Siguiente comprobante"
                  onPress={() => {
                    loaded(false);
                    fail("");
                    select((index + 1) % items.length);
                  }}
                />
              )}
              {item.amount !== null && (
                <PrimaryButton
                  label="Revisar registro del pago"
                  disabled={!!session && !imageReady}
                  onPress={() => start("apply")}
                />
              )}
              {item.amount === null && <Note>Verifica el importe antes de asignar el pago manualmente.</Note>}
              <View>
                <ReviewOption icon="create-outline" label="Asignar pago manualmente" onPress={() => { loaded(false); assign(true); }} />
                <Text style={s.section}>Retirar de pendientes</Text>
                <ReviewOption icon="document-outline" label={labels.mistake}
                  hint="Se retira sin avisar al socio." onPress={() => start("mistake")} />
                <ReviewOption icon="chatbubble-ellipses-outline" label={labels.dismiss}
                  hint="Si el socio espera respuesta, recibirá el motivo." onPress={() => start("dismiss")} />
              </View>
            </>
          ) : (
            <>
              {preview ? (
                <>
                  {preview.reason && <Note>{preview.reason}</Note>}
                  <View style={s.card}>
                    <Text style={s.strong}>Plan de pago</Text>
                    {preview.rows.map((r) => (
                      <AmountRow key={r.period} label={periodName(r.period)} value={money(r.total)} />
                    ))}
                  </View>
                  {!preview.eligible && (
                    <Note>
                      Revisa el saldo, el estado del socio y los meses disponibles del ciclo antes de aprobar.
                    </Note>
                  )}
                  <PrimaryButton
                    label={labels.approve}
                    disabled={!preview.eligible}
                    onPress={() => start("approve")}
                  />
                </>
              ) : (
                !error && <Note>Consultando liquidez y cuotas…</Note>
              )}
              {preview && Number.isInteger(preview.maxTerm) ? (
                <GhostButton label="Modificar condiciones" onPress={() => edit(true)} />
              ) : session && error ? (
                <GhostButton label="Abrir revisión web" onPress={() => onManual(item)} />
              ) : null}
              <GhostButton label={labels.reject} onPress={() => start("reject")} />
            </>
          )}
        </>
      )}
      {!!error && <FormError text={error} />}
    </Sheet>
  );
}
const s = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 10 },
  caption: { color: brand.muted, fontSize: 14, lineHeight: 19 },
  section: { color: brand.muted, fontWeight: "700", fontSize: 13, borderTopWidth: 1, borderColor: brand.line, paddingTop: 16, marginTop: 8, marginBottom: 4 },
  card: { gap: 7, padding: 16, borderRadius: 18, backgroundColor: "white" },
  value: { fontFamily: display, fontSize: 25, color: brand.forest },
  strong: { fontWeight: "700", fontSize: 16, color: brand.ink },
  text: { fontSize: 15, color: brand.muted },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
});
