import { PaymentBreakdown } from "./PaymentBreakdown";
import { asCents, reconciles, reversalEntries } from "./paymentSummary";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Text, View } from "react-native";
import { api, ApiError, type Session } from "../api";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { money, periodName } from "../member/format";
import { Card, Row, s } from "../member/ui";

type Line = { id: string; type?: string; label: string; period: string; amount: number; fine: number; before: number; after: number };
type Review = {
  revision: string;
  total: number;
  people: { name: string; amount: number; lines: Line[] }[];
};

export function ReversePayment({ path, source, date, session, onClose, onDone, onSessionEnd }: {
  path: string; source: string; date: string; session: Session; onClose: () => void; onDone: () => void; onSessionEnd: () => void;
}) {
  const [review, setReview] = useState<Review>();
  const [reason, edit] = useState("");
  const [error, fail] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    if (review || error) return;
    let active = true;
    api<Review>(path + "/preview", session, {}).then(result => {
      if (!active) return;
      const entries = result.people.flatMap(person => reversalEntries(person.lines));
      if (!result.revision || !entries.length || !reconciles(asCents(result.total), entries) ||
          result.people.some(p => !p.lines.length || !reconciles(asCents(p.amount), reversalEntries(p.lines)))) {
        fail("El desglose no coincide con el pago. Actualiza el historial.");
        return;
      }
      setReview(result);
    }).catch(e => {
      if (!active) return;
      if (e instanceof ApiError && e.status === 401) onSessionEnd();
      else fail(e instanceof Error ? e.message : "No se pudo consultar el pago.");
    });
    return () => { active = false; };
  }, [path, session, onSessionEnd, review, error]);

  async function submit() {
    if (!review || !confirm || reason.trim().length < 5 || lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const result = await api<{ success: boolean }>(path + "/confirm", session, {
        revision: review.revision, reason: reason.trim(),
      });
      if (!result.success) throw Error();
      onDone();
    } catch (e) {
      wait(false);
      if (e instanceof ApiError && e.status === 401) onSessionEnd();
      else fail(e instanceof ApiError && [400, 403, 404, 409].includes(e.status)
        ? e.message : "No se pudo confirmar el resultado. Actualiza el historial antes de volver a intentarlo.");
    }
  }

  return (
    <Sheet visible busy={busy} onClose={onClose} title={confirm ? "Confirmar anulación" : "Anular pago"} subtitle={date}>
      {error ? <FormError text={error} /> : !review ? <ActivityIndicator /> : <>
        <Row>
          <Text style={s.label}>Ingreso que se anula</Text>
          <Text style={s.amount}>{money(review.total)}</Text>
        </Row>
        <Text style={s.small}>{source}</Text>
        <Note>{review.people.length > 1
          ? "Se anulará el pago completo de los " + review.people.length + " socios. No puedes retirar solo una parte."
          : "Se anulará el pago completo."} Esta acción no devuelve dinero al banco.</Note>
        {review.people.map(person => (
          <Card key={person.lines[0].id}>
            <Row>
              <Text style={[s.label, { flex: 1 }]}>{person.name}</Text>
              <Text style={s.amount}>{money(person.amount)}</Text>
            </Row>
            <PaymentBreakdown entries={reversalEntries(person.lines)} />
            {person.lines.map(line => (
              <View key={line.id} style={{ gap: 4 }}>
                <Text style={s.label}>{line.label} · {periodName(line.period)}</Text>
                <Text style={s.small}>Pendiente sin multas · {money(line.before)} → {money(line.after)}</Text>
                {line.fine > 0 && <Text style={s.small}>Multa cobrada que se anula · {money(line.fine)}</Text>}
              </View>
            ))}
          </Card>
        ))}
        <Text style={s.small}>Las multas se recalculan según las reglas del grupo.</Text>
        {confirm ? <>
          <Text style={s.label}>Motivo</Text>
          <Text style={s.text}>{reason.trim()}</Text>
          <PrimaryButton tone="danger" label={"Sí, anular " + money(review.total)} busy={busy} onPress={submit} />
          <GhostButton label="Volver a revisar" onPress={() => !busy && setConfirm(false)} />
        </> : <>
          <Field label="Motivo de la anulación" hint="Entre 5 y 300 caracteres">
            <TextBox value={reason} onChangeText={edit} placeholder="Ej. Transferencia duplicada" maxLength={300} />
          </Field>
          <PrimaryButton label="Revisar anulación" disabled={reason.trim().length < 5}
            onPress={() => { Keyboard.dismiss(); setConfirm(true); }} />
        </>}
      </>}
      {!busy && <GhostButton label={error ? "Cerrar" : "Cancelar"} onPress={onClose} />}
    </Sheet>
  );
}
