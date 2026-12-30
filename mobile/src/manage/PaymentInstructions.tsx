import { useRef, useState } from "react";
import { Text } from "react-native";
import { api, type Session } from "../api";
import { FieldInput } from "../components/FieldInput";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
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
  async function save(text: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api("manage/services/instructions", session, { revision: settings.revision, instructions: text });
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
      subtitle="Datos que verá el cliente al contratar"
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
        Publica solo los datos necesarios para recibir pagos. Los verán los clientes de todos los planes
        individuales.
      </Text>
      {!!error && <FormError text={error} />}
      <PrimaryButton
        label="Revisar instrucciones"
        disabled={!instructions || instructions === settings.instructions.trim()}
        busy={busy}
        onPress={() =>
          show({
            title: "¿Publicar estas instrucciones?",
            message: instructions,
            actions: [
              { label: "Volver", tone: "cancel" },
              { label: "Publicar", onPress: () => save(instructions) },
            ],
          })
        }
      />
      {!!settings.instructions.trim() && (
        <GhostButton
          label="Pausar nuevas contrataciones"
          disabled={busy}
          onPress={() =>
            show({
              title: "¿Pausar nuevas contrataciones?",
              message:
                "Se borrarán los datos de pago publicados. Para volver a aceptar clientes tendrás que publicarlos otra vez. Las renovaciones y solicitudes enviadas seguirán disponibles.",
              actions: [
                { label: "Volver", tone: "cancel" },
                { label: "Pausar contrataciones", tone: "danger", onPress: () => save("") },
              ],
            })
          }
        />
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
