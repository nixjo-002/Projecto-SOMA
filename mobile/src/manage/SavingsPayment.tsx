import { FineReceipt } from "../member/FineReceipt";
import { adminFeedback } from "./adminFeedback";
import { PaymentBreakdown } from "./PaymentBreakdown";
import { asCents, reconciles } from "./paymentSummary";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { money, periodName } from "../member/format";
import { BigMoney, Card, Divider, Eyebrow, Row, s } from "../member/ui";
import type { Line, SavingsOptions } from "./paymentPlan";

type Review = {
  available: number;
  debt: number;
  applied: number;
  remaining: number;
  after: number;
  paid: { id: string; type?: string; covered: number; fine: number }[];
  revision: string;
};
function savingsEntries(review: Review) {
  return review.paid.map(row => ({
    id: row.id, type: row.type, amount: asCents(row.covered), fine: asCents(row.fine),
  }));
}

type Props = {
  session: Session;
  path: string;
  member: string;
  people: SavingsOptions["people"];
  lines: Line[];
  today: string;
  back: () => void;
  close: () => void;
  done: (amount: number) => void;
  end?: () => void;
};

export function SavingsPayment({ session, path, member, people, lines, today, back, close, done, end }: Props) {
  const [source, choose] = useState(member);
  const [search, setSearch] = useState("");
  const [picker, pick] = useState(false);
  const [limit, more] = useState(8);
  const [ids, select] = useState(() => lines.filter(line => line.day <= today).map(line => line.id));
  const [review, show] = useState<Review>();
  const [busy, wait] = useState(false);
  const [blocked, block] = useState(false);
  const [error, fail] = useState("");
  const lock = useRef(false);
  const owner = people.find(p => p.id === source)!;
  const debtor = people.find(p => p.id === member)!;
  const selected = lines.filter(line => ids.includes(line.id));
  const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const matches = people.filter(p => plain(search).trim().split(/\s+/).every(word => plain(p.name).includes(word)));

  async function submit() {
    if (lock.current || blocked || !selected.length || (review && !review.applied)) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const input = { source, ids: selected.map(line => line.id) };
      if (!review) {
        const result = await api<Review>(path + "/savings/preview", session, input);
        const applied = asCents(result.applied);
        if (!result.revision || !reconciles(applied, savingsEntries(result)) ||
            result.paid.some(row => !ids.includes(row.id)) ||
            asCents(result.available) - applied !== asCents(result.after) ||
            asCents(result.debt) - applied !== asCents(result.remaining)) {
          fail("El desglose no coincide con los saldos. Actualiza Caja.");
          block(true);
          return;
        }
        show(result);
      } else {
        const result = await api<{ done: boolean; applied: number }>(path + "/savings/confirm", session, {
          ...input, revision: review.revision,
        });
        if (!result.done) throw Error();
        if (result.applied > 0) adminFeedback("apply");
        done(result.applied);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end?.();
      else if (review || (e instanceof ApiError && [403, 409].includes(e.status))) {
        block(true);
        fail(e instanceof ApiError && e.status === 409 ? e.message : "No se pudo confirmar. Consulta el historial antes de volver a intentarlo.");
      } else fail(e instanceof Error ? e.message : "No se pudo consultar el ahorro.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }

  return (
    <Sheet key={picker ? "people" : review ? "review" : "select"} visible fullHeight busy={busy}
      onClose={blocked ? close : picker ? () => pick(false) : review ? () => show(undefined) : back}
      title={picker ? "Elegir ahorrador" : review ? "Revisar pago" : "Pagar con ahorro"}
      subtitle={"Deuda de " + debtor.name}>
      {!!error && <FormError text={error} />}
      {blocked ? <GhostButton label="Cerrar y actualizar Caja" onPress={close} /> : picker ? (
        <>
          <TextBox value={search} onChangeText={setSearch} placeholder="Buscar por apellido o nombre" />
          <Card>
            {matches.slice(0, limit).map(p => (
              <Tap key={p.id} accessibilityRole="radio" accessibilityState={{ checked: source === p.id }}
                style={[s.row, { minHeight: 46 }]} onPress={() => { choose(p.id); pick(false); fail(""); }}>
                <Ionicons name={source === p.id ? "radio-button-on" : "radio-button-off"} color={brand.forest} size={22} />
                <Text style={[s.label, { flex: 1 }]}>{p.name}{p.id === member ? " · Propio" : ""}</Text>
              </Tap>
            ))}
            {!matches.length && <Note>Sin coincidencias.</Note>}
          </Card>
          {matches.length > limit && <GhostButton label="Ver más personas" onPress={() => more(limit + 8)} />}
        </>
      ) : review ? (
        <>
          <Card>
            <Eyebrow>Se descontará del ahorro de cuota</Eyebrow>
            <BigMoney value={review.applied} size={36} />
            <Text style={s.label}>{owner.name}</Text>
            <Text style={s.small}>Disponible {money(review.available)} · Quedará {money(review.after)}</Text>
          </Card>
          <Card>
            <Eyebrow>Cargos elegidos · {money(review.debt)}</Eyebrow>
            {review.applied > 0 && <PaymentBreakdown entries={savingsEntries(review)} />}
            {selected.map(line => {
              const paid = review.paid.find(row => row.id === line.id);
              return (
                <Row key={line.id}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>{line.label}</Text>
                    <Text style={s.small}>{periodName(line.period)}</Text>
                    {!!paid?.fine && <FineReceipt preview fine={paid.fine} base={paid.covered - paid.fine} />}
                  </View>
                  <Text style={s.label}>{paid ? money(paid.covered) : "Sin cubrir"}</Text>
                </Row>
              );
            })}
            <Divider />
            <Text style={s.label}>Quedará pendiente de lo elegido · {money(review.remaining)}</Text>
          </Card>
          <Note>{review.applied > 0
            ? "No entra efectivo a Caja. Al cierre, " + owner.name + " recibirá " + money(review.applied) + " menos."
            : "No hay ahorro disponible para este pago."}</Note>
          {review.applied > 0 && <PrimaryButton label={"Confirmar pago de " + money(review.applied)} busy={busy} onPress={submit} />}
          <GhostButton label="Modificar" disabled={busy} onPress={() => show(undefined)} />
        </>
      ) : (
        <>
          <Field label="¿De quién se usará el ahorro de cuota?">
            <Tap accessibilityRole="button" disabled={busy} style={[s.row, { backgroundColor: "white", borderRadius: 16, padding: 16 }]}
              onPress={() => { setSearch(""); pick(true); }}>
              <Text style={[s.label, { flex: 1 }]}>{owner.name}{source === member ? " · Propio" : ""}</Text>
              <Ionicons name="chevron-forward" size={20} color={brand.forest} />
            </Tap>
          </Field>
          <Note>Se cubrirán primero los cargos más antiguos. Si el ahorro no alcanza, el último abono puede ser parcial.</Note>
          <Card>
            {lines.map(line => {
              const checked = ids.includes(line.id);
              return (
                <Tap key={line.id} disabled={busy} accessibilityRole="checkbox" accessibilityState={{ checked }}
                  onPress={() => select(checked ? ids.filter(id => id !== line.id) : [...ids, line.id])}
                  style={[s.row, { minHeight: 52 }]}>
                  <Ionicons name={checked ? "checkbox" : "square-outline"} color={brand.forest} size={23} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>{line.label}</Text>
                    <Text style={s.small}>{periodName(line.period)}{line.day > today ? " · Anticipo" : ""}</Text>
                  </View>
                  <Text style={s.label}>{money((line.base + line.fine) / 100)}</Text>
                </Tap>
              );
            })}
          </Card>
          <PrimaryButton label="Revisar pago" onPress={submit} disabled={!ids.length} busy={busy} />
          <GhostButton label="Volver al pago normal" disabled={busy} onPress={back} />
        </>
      )}
    </Sheet>
  );
}
