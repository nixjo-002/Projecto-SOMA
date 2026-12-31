import { usePanelRead } from "./usePanelRead";
import { validMonth } from "./vouchers";
import { FineReceipt } from "../member/FineReceipt";
import { ReversePayment } from "./ReversePayment";
import { receiptImage } from "./receiptImage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { longDay, money, periodName } from "../member/format";
import { Card, Divider, Empty, Eyebrow, Row, s } from "../member/ui";

export type Line = { id: string; label: string; period: string; amount: number; fine: number };
type Shared = { unavailable: true } | { total: number; people: { name: string; total: number; lines: Line[] }[] };
type Reversal = {
  id: string; day?: string; time?: string; actor: string; reason: string; total: number | null;
  people: { name: string; amount: number | null; own: boolean }[];
};
type History = {
  reversals?: Reversal[];
  payments: { id: string; day: string; bank: string | null; photo: boolean; shared?: Shared; total: number; lines: Line[] }[];
  transfers: (Line & { day: string })[];
  actions: { id: string; day: string; label: string; undone: string | null }[];
};

function Reversals({ rows, today, initial }: { rows: Reversal[]; today: string; initial: boolean }) {
  const [expanded, expand] = useState(initial);
  const [selected, select] = useState(initial ? rows[0].id : "");
  const [limit, more] = useState(5);
  const amount = (value: number | null) => value == null ? "Sin importe" : money(value);
  return (
    <Card>
      <Tap accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => expand(!expanded)}
        style={[s.row, { minHeight: 44 }]}>
        <Ionicons name="arrow-undo-outline" size={20} color={brand.forest} />
        <Text style={[s.label, { flex: 1 }]}>Pagos anulados · {rows.length}</Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={brand.forest} />
      </Tap>
      {expanded && <>
        <Text style={s.small}>Estos pagos ya no cuentan como abonos.</Text>
        {rows.slice(0, limit).map(row => {
          const open = selected === row.id;
          const own = row.people.find(p => p.own);
          return (
            <View key={row.id} style={{ gap: 12 }}>
              <Divider />
              <Tap accessibilityRole="button" accessibilityState={{ expanded: open }}
                onPress={() => select(open ? "" : row.id)} style={[s.row, { minHeight: 48 }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.label}>{row.day ? longDay(row.day, today) : "Fecha desconocida"}{row.time && " · " + row.time}</Text>
                  <Text style={s.small}>{row.people.length > 1 ? "Parte de este socio" : "Pago individual"}</Text>
                </View>
                <Text style={s.amount}>{amount(own?.amount ?? null)}</Text>
                <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={brand.forest} />
              </Tap>
              {open && <>
                <View style={{ backgroundColor: brand.paper, padding: 14, borderRadius: 14, gap: 6 }}>
                  <Text style={s.small}>Anulado por</Text>
                  <Text style={s.label}>{row.actor}</Text>
                  <Text style={s.small}>Motivo</Text>
                  <Text selectable style={s.text}>{row.reason || "Sin motivo registrado"}</Text>
                </View>
                {row.people.length > 1 && <>
                  <Eyebrow>Socios afectados</Eyebrow>
                  {row.people.map((person, index) => (
                    <Row key={index}>
                      <Text style={[s.text, { flex: 1 }]}>{person.name}</Text>
                      <Text style={s.label}>{amount(person.amount)}</Text>
                    </Row>
                  ))}
                  <Row>
                    <Text style={[s.label, { flex: 1 }]}>Total anulado</Text>
                    <Text style={s.amount}>{amount(row.total)}</Text>
                  </Row>
                </>}
              </>}
            </View>
          );
        })}
        {rows.length > limit && (
          <Tap accessibilityRole="button" onPress={() => more(limit + 5)} style={{ paddingVertical: 14 }}>
            <Text style={s.label}>Ver más anulaciones</Text>
          </Tap>
        )}
      </>}
    </Card>
  );
}


export function Allocation({ line }: { line: Line }) {
  return (
    <Row>
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{line.label}</Text>
        <Text style={s.small}>{validMonth(line.period) ? periodName(line.period) : line.period}</Text>
        {line.fine > 0 && <FineReceipt fine={line.fine} base={line.amount - line.fine} />}
      </View>
      <Text style={s.amount}>{money(line.amount)}</Text>
    </Row>
  );
}

// No se guarda la foto en el almacén de copias. Solo se pide al abrir el comprobante.
export function Photo({ path, session }: { path: string; session: Session }) {
  const [state, set] = useState<"closed" | "open" | "error">("closed");
  if (state === "open") return (
    <View style={{ gap: 8 }}>
      <Image
        source={receiptImage(session, path)}
        accessibilityLabel="Comprobante del abono" resizeMode="contain"
        style={{ width: "100%", height: 380, backgroundColor: brand.paper }}
        onError={() => set("error")}
      />
      <Tap accessibilityRole="button" onPress={() => set("closed")} style={{ paddingVertical: 12 }}>
        <Text style={s.label}>Ocultar foto</Text>
      </Tap>
    </View>
  );
  return (
    <Tap accessibilityRole="button" onPress={() => set("open")} style={[s.row, { minHeight: 44 }]}>
      <Ionicons name="image-outline" size={20} color={brand.forest} />
      <Text style={[s.label, { flex: 1 }]}>{state === "error" ? "No se pudo abrir. Reintentar" : "Ver foto del comprobante"}</Text>
    </Tap>
  );
}

export function MemberHistory({ path, session, today, onSessionEnd, onReversed, version = 0, allowed = true }: {
  version?: string | number; allowed?: boolean;
  path: string; session: Session; today: string; onReversed: () => void; onSessionEnd: () => void;
}) {
  const { data: history, error: message, verified } = usePanelRead<History>(session, path, onSessionEnd, version);
  const [selected, select] = useState("");
  const [reversing, reverse] = useState(false);
  const [limit, more] = useState(10);
  const canReverse = verified && allowed;
  const reversalColor = canReverse ? brand.danger : brand.muted;
  if (reversing && !canReverse) reverse(false);
  if (!history && message && !allowed) return <Empty title="Historial no disponible" />;
  if (!history && message) return <Empty title="Historial no disponible" text={message + " Desliza hacia abajo para actualizar."} />;
  if (!history) return <ActivityIndicator accessibilityLabel="Consultando historial" color={brand.forest} />;
  return (
    <>
      {allowed && !!message && <Text style={s.small}>Historial sin actualizar. Desliza para reintentar.</Text>}
      {!!history.reversals?.length && (
        <Reversals rows={history.reversals} today={today} initial={!history.payments.length} />
      )}
      {history.payments.length ? (
        <Eyebrow>Abonos del socio · {history.payments.length}</Eyebrow>
      ) : history.reversals?.length ? (
        <Empty title="Sin abonos vigentes" text="Puedes consultar los pagos anulados en esta misma ficha." />
      ) : (
        <Empty pose="notebook" title="Sin abonos registrados"
          text="Aquí verás la fecha, el monto y el detalle de cada pago que se registre para este socio." />
      )}
      {history.payments.slice(0, limit).map(payment => {
        const open = selected === payment.id;
        const shared = payment.shared;
        const split = shared && "people" in shared ? shared : undefined;
        return (
          <Card key={payment.id}>
            <Tap accessibilityRole="button" accessibilityState={{ expanded: open }}
              onPress={() => { reverse(false); select(open ? "" : payment.id); }} style={s.row}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.label}>{longDay(payment.day, today)}</Text>
                {shared && <Text style={[s.label, { color: brand.forest }]}>Pago compartido</Text>}
                <Text style={s.small}>{payment.bank || "Abono registrado"}{payment.photo ? " · Con foto" : ""}</Text>
              </View>
              <Text style={s.amount}>{money(payment.total)}</Text>
              <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={brand.forest} />
            </Tap>
            {open && <>
              <Divider />
              {shared && <Eyebrow>Abono a este socio</Eyebrow>}
              {payment.lines.map(line => <Allocation key={line.id} line={line} />)}
              {shared && !split && (
                <Text style={s.small}>El reparto no coincide con el comprobante. Revisa el pago en Caja.</Text>
              )}
              {split && <>
                <Divider />
                <Eyebrow>Otros socios del mismo pago</Eyebrow>
                {split.people.map(person => (
                  <View key={person.lines[0].id} style={{ gap: 8 }}>
                    <Row>
                      <Text style={[s.label, { flex: 1 }]}>{person.name}</Text>
                      <Text style={s.amount}>{money(person.total)}</Text>
                    </Row>
                    {person.lines.map(line => <Allocation key={line.id} line={line} />)}
                  </View>
                ))}
                <Divider />
                <Row>
                  <Text style={[s.label, { flex: 1 }]}>Total del pago</Text>
                  <Text style={[s.amount, { color: brand.forest }]}>{money(split.total)}</Text>
                </Row>
              </>}
              {payment.photo && <Photo path={path + "/" + payment.id} session={session} />}
              {!(shared && !split) && <>
                <Tap accessibilityRole="button" accessibilityState={{ disabled: !canReverse }}
                  disabled={!canReverse} onPress={() => { if (canReverse) reverse(true); }} style={[s.row, { minHeight: 44 }]}>
                  <Ionicons name={canReverse ? "arrow-undo-outline" : "lock-closed-outline"} size={18} color={reversalColor} />
                  <Text style={[s.label, { color: reversalColor }]}>Anular pago completo</Text>
                </Tap>
                {reversing && canReverse && <ReversePayment path={path + "/" + payment.id} session={session}
                  source={payment.bank || (payment.photo ? "Foto adjunta" : "Sin banco registrado")}
                  date={longDay(payment.day, today)} onClose={() => reverse(false)}
                  onDone={onReversed} onSessionEnd={onSessionEnd} />}
              </>}
            </>}
          </Card>
        );
      })}
      {limit < history.payments.length && (
        <Tap accessibilityRole="button" style={{ padding: 12 }} onPress={() => more(limit + 10)}>
          <Text style={s.label}>Ver más abonos</Text>
        </Tap>
      )}
      {history.transfers.length > 0 && <>
        <Eyebrow>Compensaciones internas</Eyebrow>
        <Text style={s.small}>Se cubrieron con fondos existentes del grupo. No ingresó dinero nuevo.</Text>
        {history.transfers.map(t => (
          <Card key={t.id}><Text style={s.small}>{longDay(t.day, today)}</Text><Allocation line={t} /></Card>
        ))}
      </>}
      {history.actions.length > 0 && <>
        <Eyebrow>Acciones administrativas recientes</Eyebrow>
        {history.actions.map(a => (
          <Card key={a.id}>
            <Text style={s.label}>{a.label}</Text>
            <Text style={s.small}>{longDay(a.day, today)}{a.undone ? " · Revertida el " + longDay(a.undone, today) : ""}</Text>
          </Card>
        ))}
      </>}
    </>
  );
}
