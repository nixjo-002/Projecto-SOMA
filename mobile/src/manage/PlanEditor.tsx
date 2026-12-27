import { useRef, useState } from "react";
import { Text } from "react-native";
import { api, type Session } from "../api";
import { money } from "../business/model";
import { FieldInput } from "../components/FieldInput";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Field, PrimaryButton, Sheet, FormError } from "../member/finance/kit";
import { Eyebrow, s } from "../member/ui";
import { sessionEndMessage } from "../member/useMemberGroup";
import { Browse } from "../business/Browse";
import { planTerms, type Plan, type Services } from "./services";

function describe(p: Pick<Plan, "cents" | "months" | "grace" | "reminder">) {
  return (
    money(p.cents) +
    " por " +
    (p.months === 1 ? "1 mes" : p.months + " meses") +
    " · Gracia de " +
    p.grace +
    " días · Aviso " +
    (p.reminder ?? 7) +
    " días antes"
  );
}

export default function PlanEditor({
  plan,
  session,
  changes,
  onSessionEnd,
  close,
  done,
}: {
  plan: Plan;
  session: Session;
  changes: Services["changes"];
  onSessionEnd: () => void;
  close: () => void;
  done: () => void;
}) {
  const [price, setPrice] = useState((plan.cents / 100).toFixed(2));
  const [months, setMonths] = useState(String(plan.months));
  const [grace, setGrace] = useState(String(plan.grace));
  const [reminder, setReminder] = useState(String(plan.reminder ?? 7));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, fail] = useState("");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const terms = planTerms(price, months, grace, reminder);
  const history = changes.filter((x) => x.plan === plan.code);
  async function save() {
    if (!terms || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api("manage/services/plan", session, { plan: plan.code, revision: plan.revision, ...terms });
      done();
    } catch (e) {
      if (sessionEndMessage(e)) onSessionEnd();
      else
        fail(
          (e instanceof Error ? e.message : "Error al guardar.") + " Cierra y actualiza antes de reintentar.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={plan.title} subtitle="Condiciones para próximos pagos" busy={busy} onClose={close}>
      <Field label="Precio total del período en USD">
        <FieldInput value={price} keyboardType="decimal-pad" onChangeText={setPrice} />
      </Field>
      <Field label="Duración en meses" hint="De 1 a 36">
        <FieldInput value={months} keyboardType="number-pad" onChangeText={setMonths} />
      </Field>
      <Field label="Días de gracia" hint="De 0 a 30 días de acceso después del vencimiento">
        <FieldInput value={grace} keyboardType="number-pad" onChangeText={setGrace} />
      </Field>
      <Field label="Aviso en el inicio de la app" hint="Entre 1 y 30 días antes del vencimiento">
        <FieldInput value={reminder} keyboardType="number-pad" onChangeText={setReminder} />
      </Field>
      {!terms && (
        <FormError text="Revisa los plazos y el precio. Usa entre $0,01 y $100.000,00 con hasta dos decimales." />
      )}
      {!!error && <FormError text={error} />}
      <PrimaryButton
        label="Revisar cambios"
        busy={busy}
        disabled={!terms || describe(terms) === describe(plan)}
        onPress={() =>
          terms &&
          show({
            title: "Actualizar " + plan.title,
            message:
              "Los períodos pagados y los comprobantes pendientes conservan sus condiciones. El aviso se actualiza para todos los titulares de este plan.",
            details: [
              { label: "Actual", value: describe(plan) },
              { label: "Nuevo", value: describe(terms), highlight: true },
            ],
            actions: [
              { label: "Volver", tone: "cancel" },
              { label: "Guardar condiciones", onPress: save },
            ],
          })
        }
      />
      {!!history.length && (
        <>
          <Eyebrow>Cambios recientes</Eyebrow>
          <Browse items={history} hint="Fecha o responsable" label={(x) => x.day + " " + x.actor}>
            {(x) => (
              <Text key={x.revision} style={s.text}>
                {x.day} · {x.actor}
                {"\n"}
                {describe(x.before)}
                {"\n"}→ {describe(x.after)}
              </Text>
            )}
          </Browse>
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
