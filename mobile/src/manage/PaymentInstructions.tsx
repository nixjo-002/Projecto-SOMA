import { useRef, useState } from "react";
import { Text } from "react-native";
import { api, type Session } from "../api";
import { FieldInput } from "../components/FieldInput";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Field, FormError, PrimaryButton, Sheet } from "../member/finance/kit";
import { s } from "../member/ui";
import { sessionEndMessage } from "../member/useMemberGroup";
import type { Services } from "./services";
export function PaymentInstructions({
  session,
  onSessionEnd,
  settings,
  close,
  done,
}: {
  session: Session;
  onSessionEnd: () => void;
  settings: Services["settings"];
  close: () => void;
  done: () => void;
}) {
  const [value, edit] = useState(settings.instructions);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  const instructions = value.trim();
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api("manage/services/instructions", session, { revision: settings.revision, instructions });
      done();
    } catch (e) {
      if (sessionEndMessage(e)) onSessionEnd();
      else fail(e instanceof Error ? e.message : "Actualiza antes de reintentar.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet
      visible
      title="Cómo pagar a SOMA"
      subtitle="Visible para los socios en todos los planes individuales"
      onClose={close}
      busy={busy}
    >
      <Field label="Instrucciones de pago" hint={value.length + " de 800 caracteres"}>
        <FieldInput
          accessibilityLabel="Instrucciones de pago"
          value={value}
          multiline
          editable={!busy}
          maxLength={800}
          onChangeText={edit}
          style={{ minHeight: 155, textAlignVertical: "top" }}
          placeholder="Indica el banco, tipo y número de cuenta, titular y referencia que necesitas."
        />
      </Field>
      <Text style={s.small}>
        Incluye solo los datos necesarios para recibir pagos. Si dejas el texto vacío se detienen las nuevas
        contrataciones. Las renovaciones y solicitudes enviadas siguen disponibles.
      </Text>
      {!!error && <FormError text={error} />}
      <PrimaryButton
        label="Revisar instrucciones"
        disabled={instructions === settings.instructions}
        busy={busy}
        onPress={() =>
          show({
            title: instructions ? "¿Publicar estas instrucciones?" : "¿Pausar nuevas contrataciones?",
            message: instructions || "Se ocultarán las instrucciones de pago.",
            actions: [
              { label: "Volver", tone: "cancel" },
              { label: instructions ? "Publicar" : "Pausar", onPress: save },
            ],
          })
        }
      />
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
