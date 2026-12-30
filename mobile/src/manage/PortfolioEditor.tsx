import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { api, ApiError, type Session } from "../api";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { money, periodName } from "../member/format";
import { Card, Row, s } from "../member/ui";
import { decimal } from "./activityDraft";
import { normalized } from "./cycle";
import type { Contract, Portfolio } from "./portfolio";

type Plan = {
  revision?: string;
  rate?: number;
  day?: number;
  total: number;
  totalInterest: number;
  rows: { period: string; capital: number; interest: number; total: number }[];
  funding?: { name: string; bucket: string; amount: number }[];
};
export function PortfolioEditor({
  session,
  path,
  data,
  loan,
  close,
  done,
  end,
}: {
  session: Session;
  path: string;
  data: Portfolio;
  loan?: Contract;
  close: () => void;
  done: (message: string) => void;
  end: () => void;
}) {
  const [person, pick] = useState("");
  const [query, search] = useState("");
  const [amount, type] = useState("");
  const [term, months] = useState("");
  const [plan, show] = useState<Plan>();
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const lock = useRef(false);
  const people = data.members.filter((m) => m.active && normalized(m.name).includes(normalized(query)));
  const selected = data.members.find((m) => m.id === person);
  const min = (loan?.paidCount || 0) + 1;
  const max = loan?.max ?? data.max;
  const cap = data.limit > 0 ? Math.min(data.limit, data.available) : data.available;
  const valid =
    (loan || (selected && decimal(amount) > 0 && decimal(amount) <= cap)) &&
    /^\d{1,2}$/.test(term) &&
    Number(term) >= min &&
    Number(term) <= max &&
    Number(term) !== loan?.months;
  const back = () => {
    fail("");
    if (plan) show(undefined);
    else if (loan) close();
    else pick("");
  };
  async function submit() {
    if (lock.current || !valid) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      const payload = loan
        ? { id: loan.id, revision: loan.revision, months: Number(term) }
        : { member: person, amount: decimal(amount), months: Number(term), revision: plan?.revision };
      if (!plan) show(await api<Plan>(path + (loan ? "reschedule" : "preview"), session, payload));
      else {
        await api(path + (loan ? "restructure" : "create"), session, payload);
        done(loan ? "Plazo actualizado." : "Préstamo registrado.");
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else {
        show(undefined);
        fail(e instanceof Error ? e.message : "Revisa la cartera antes de volver a intentar.");
      }
    } finally {
      lock.current = false;
      working(false);
    }
  }
  return (
    <Sheet
      visible
      fullHeight
      title={plan ? "Revisar cuotas" : loan ? "Cambiar plazo" : "Nuevo préstamo"}
      busy={busy}
      onBack={selected || plan || loan ? back : undefined}
      onClose={close}
      pageKey={plan ? "plan" : selected?.id || "start"}
      footer={
        selected || loan ? (
          <View style={{ gap: 8 }}>
            <FormError text={error} />
            <PrimaryButton
              busy={busy}
              disabled={!valid}
              label={
                plan
                  ? loan
                    ? "Confirmar cambio de plazo"
                    : "Otorgar " + money(decimal(amount))
                  : "Ver plan de pagos"
              }
              onPress={() => void submit()}
            />
          </View>
        ) : undefined
      }
    >
      {!selected && !loan ? (
        <>
          <TextBox value={query} onChangeText={search} placeholder="Buscar socio activo" />
          {!people.length && <Note>Sin socios activos para esta búsqueda.</Note>}
          {people.map((m) => (
            <GhostButton key={m.id} label={m.name} onPress={() => pick(m.id)} />
          ))}
        </>
      ) : (
        <>
          <Text style={s.title}>{loan?.name || selected?.name}</Text>
          {!plan ? (
            <>
              {loan ? (
                <Note>
                  Plazo actual de {loan.months} meses. Ya se pagaron {loan.paidCount} cuotas de capital. El nuevo
                  plazo incluye esas cuotas.
                </Note>
              ) : (
                <Field
                  label="Monto a prestar"
                  hint={"Disponible hasta " + money(cap)}
                  error={amount && decimal(amount) > cap ? "El monto supera el disponible." : undefined}
                >
                  <TextBox value={amount} onChangeText={type} placeholder="$ 0,00" keyboardType="decimal-pad" />
                </Field>
              )}
              <Field
                label={loan ? "Nuevo plazo total" : "Número de cuotas"}
                hint={
                  min === max
                    ? min + " meses"
                    : "De " + min + " a " + max + " meses, hasta diciembre de " + data.year
                }
              >
                <TextBox
                  keyboardType="number-pad"
                  value={term}
                  onChangeText={months}
                  maxLength={2}
                  placeholder="Meses"
                />
              </Field>
              <Text style={s.small}>Interés mensual · {loan?.rate ?? data.rate} %</Text>
            </>
          ) : (
            <>
              <Card>
                <Row>
                  <Text style={s.text}>Capital</Text>
                  <Text style={s.label}>{money(plan.total - plan.totalInterest)}</Text>
                </Row>
                <Row>
                  <Text style={s.text}>Interés · {plan.rate ?? loan?.rate} % mensual</Text>
                  <Text style={s.label}>{money(plan.totalInterest)}</Text>
                </Row>
                <Row>
                  <Text style={s.label}>Total por cobrar</Text>
                  <Text style={s.amount}>{money(plan.total)}</Text>
                </Row>
              </Card>
              {plan.day && (
                <Text style={s.small}>
                  Vence el día {plan.day} de cada mes o el último día si el mes es más corto.
                </Text>
              )}
              {plan.rows.map((r) => (
                <View key={r.period}>
                  <Row>
                    <Text style={s.label}>{periodName(r.period)}</Text>
                    <Text style={s.label}>{money(r.total)}</Text>
                  </Row>
                  <Text style={s.small}>
                    Capital {money(r.capital)} · Interés {money(r.interest)}
                  </Text>
                </View>
              ))}
              {!!plan.funding?.length && <Text style={s.label}>Origen del dinero</Text>}
              {plan.funding?.map((r, i) => (
                <Row key={i}>
                  <Text style={[s.small, { flex: 1 }]}>
                    {r.name} · {r.bucket}
                  </Text>
                  <Text style={s.label}>{money(r.amount)}</Text>
                </Row>
              ))}
              <Note>
                {loan
                  ? "Al confirmar se reemplazarán las cuotas pendientes."
                  : "Se registrará el préstamo y SOMA podrá enviar el plan por WhatsApp."}
              </Note>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
