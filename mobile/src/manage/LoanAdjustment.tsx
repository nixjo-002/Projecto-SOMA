import { adminFeedback } from "./adminFeedback";
import { useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { api, ApiError, type Session } from "../api";
import { brand, display } from "../brand";
import { parseAmount } from "../member/finance/input";
import {
  Chips,
  Field,
  FormError,
  GhostButton,
  MoneyBox,
  Note,
  PrimaryButton,
  Sheet,
  TextBox,
} from "../member/finance/kit";
import { money, periodName, plural } from "../member/format";
import type { Loan, Preview } from "./ReviewSheet";

type Proposal = Preview & { amount: number; months: number };

// Solo para el grupo ficticio. La cuenta conectada recibe el calendario del servidor.
function example(original: Preview, amount: number, months: number): Proposal {
  const cents = Math.round(amount * 100);
  const base = Math.floor(cents / months);
  const interest = Math.round((cents * original.rate) / 100);
  return {
    ...original,
    amount,
    months,
    interest: (interest * months) / 100,
    total: (cents + interest * months) / 100,
    rows: Array.from({ length: months }, (_, i) => ({
      period: "2027-" + String(i + 1).padStart(2, "0"),
      total: (base + interest + (i === months - 1 ? cents % months : 0)) / 100,
    })),
  };
}
export function LoanAdjustment({
  loan,
  original,
  session,
  base,
  close,
  done,
  onSessionEnd,
}: {
  loan: Loan;
  original: Preview;
  session?: Session;
  base: string;
  close: () => void;
  done: () => void;
  onSessionEnd?: () => void;
}) {
  const [text, write] = useState(String(loan.amount));
  const [months, pick] = useState(Math.min(loan.months, original.maxTerm));
  const [note, explain] = useState("");
  const [plan, show] = useState<Proposal | null>(null);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [blocked, block] = useState(false);
  const lock = useRef(false);
  const amount = parseAmount(text);
  const limit = Math.min(original.available, original.maxAmount > 0 ? original.maxAmount : Infinity);
  const unchanged = amount === loan.amount && months === loan.months;
  const problem = !months
    ? "No quedan meses para cobrar cuotas en este ciclo."
    : !amount || amount < 1
      ? "Ingresa al menos $1.00 con un máximo de dos decimales."
      : amount > limit
        ? "El monto supera el disponible o el límite del grupo."
        : "";
  const run = async () => {
    if (lock.current || blocked || problem || unchanged || !amount) return;
    Keyboard.dismiss();
    lock.current = true;
    wait(true);
    fail("");
    const payload = { amount: loan.amount, months: loan.months, proposedAmount: amount, proposedMonths: months };
    try {
      if (!plan) {
        const result = session
          ? await api<Proposal>(base + "simulate", session, payload)
          : example(original, amount, months);
        if (result.amount !== amount || result.months !== months || !result.eligible) {
          fail("La propuesta ya no cumple las condiciones del grupo. Vuelve a consultar la solicitud.");
          return;
        }
        show(result);
      } else {
        if (session) {
          const response = await api<{ done: boolean }>(base + "approve", session, {
            ...payload,
            rate: plan.rate,
            first: plan.rows[0].period,
            available: plan.available,
            total: plan.total,
            note: note.trim(),
          });
          if (!response.done) throw new Error();
          adminFeedback("approve");
        }
        done();
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onSessionEnd?.();
      else {
        if (plan) block(true);
        fail(
          e instanceof ApiError && e.status > 0 && e.status < 500
            ? e.message
            : plan
              ? "No se confirmó el préstamo. Actualiza la bandeja antes de volver a intentarlo."
              : "No se pudo simular. Revisa tu conexión.",
        );
      }
    } finally {
      lock.current = false;
      wait(false);
    }
  };
  const back = () => {
    if (plan && !blocked) {
      show(null);
      fail("");
    } else close();
  };
  return (
    <Sheet
      key={plan ? "preview" : "edit"}
      visible
      fullHeight
      busy={busy}
      onClose={back}
      title={plan ? "Revisar propuesta" : "Modificar condiciones"}
      subtitle={(session ? "" : "Demostración · ") + loan.name}
    >
      <View style={s.card}>
        <Text style={s.caption}>Solicitud original</Text>
        <Text style={s.title}>
          {money(loan.amount)} · {plural(loan.months, "mes", "meses")}
        </Text>
        <Text style={s.caption}>Total a devolver · {money(original.total)}</Text>
      </View>
      {plan ? (
        <>
          <View style={s.feature}>
            <Text style={s.caption}>Nuevo préstamo · {plural(plan.months, "mes", "meses")}</Text>
            <Text style={s.total}>{money(plan.amount)}</Text>
            <Text style={s.caption}>
              Intereses al {plan.rate}% mensual · {money(plan.interest)}
            </Text>
            <Text style={s.title}>Total a devolver · {money(plan.total)}</Text>
            <Text style={s.caption}>Quedaría en caja · {money(plan.available - plan.amount)}</Text>
          </View>
          <View style={s.card}>
            <Text style={s.title}>Cuotas del socio</Text>
            {plan.rows.map((row) => (
              <View style={s.row} key={row.period}>
                <Text style={s.caption}>{periodName(row.period)}</Text>
                <Text style={s.bold}>{money(row.total)}</Text>
              </View>
            ))}
          </View>
          {!!note.trim() && <Text style={s.caption}>Nota al socio · {note.trim()}</Text>}
          <Note>
            {session
              ? "Al confirmar se creará el préstamo y el socio recibirá los cambios y el plan de pago."
              : "Solo se modificará la bandeja de demostración."}
          </Note>
          {!!error && <FormError text={error} />}
          <PrimaryButton
            disabled={blocked || busy}
            busy={busy}
            label={session ? "Confirmar y aprobar" : "Confirmar simulación"}
            onPress={run}
          />
          <GhostButton label={blocked ? "Cerrar" : "Volver a modificar"} disabled={busy} onPress={back} />
        </>
      ) : (
        <>
          <Field label="Monto propuesto" hint={`Máximo disponible · ${money(limit)}`}>
            <MoneyBox
              value={text}
              onChange={(v) => {
                if (!lock.current) {
                  write(v);
                  fail("");
                }
              }}
            />
          </Field>
          <Field label="Plazo en meses">
            <Chips
              items={Array.from({ length: original.maxTerm }, (_, i) => ({
                key: String(i + 1),
                label: String(i + 1),
              }))}
              selected={String(months)}
              onPick={(v) => {
                if (!lock.current) {
                  pick(Number(v));
                  fail("");
                }
              }}
            />
          </Field>
          <Field label="Nota para el socio · Opcional">
            <TextBox
              editable={!busy}
              multiline
              maxLength={500}
              placeholder="Explica el cambio de condiciones"
              value={note}
              onChangeText={explain}
            />
          </Field>
          {!!(problem || error) && <FormError text={problem || error} />}
          <PrimaryButton
            label="Simular préstamo"
            disabled={busy || unchanged || !!problem}
            busy={busy}
            onPress={run}
          />
          <GhostButton label="Volver a la solicitud" disabled={busy} onPress={close} />
        </>
      )}
    </Sheet>
  );
}
const s = StyleSheet.create({
  card: { padding: 16, gap: 7, borderRadius: 18, backgroundColor: "white" },
  feature: { padding: 16, gap: 7, borderRadius: 18, backgroundColor: brand.goldWash },
  title: { fontFamily: display, fontSize: 18, color: brand.ink },
  total: { fontFamily: display, fontSize: 29, color: brand.forest },
  caption: { fontSize: 15, color: brand.muted },
  bold: { fontWeight: "700", fontSize: 16, color: brand.ink },
  row: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8, paddingTop: 5 },
});
