import { FineReceipt } from "./FineReceipt";
import { useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { longDay, money } from "./format";
import { SomaMascot } from "../components/SomaMascot";
import { confirmedPayment, receiptStatus, type Receipt } from "./receiptStatus";
import type { DueGroup } from "./types";
import { BigMoney, Card, Dot, Eyebrow, Row, s } from "./ui";
import { GhostButton } from "./finance/kit";

const concepts: Record<string, string> = {
  fee: "Cuotas",
  agasajo: "Agasajo",
  loan_capital: "Capital del préstamo",
  loan_interest: "Intereses",
  adminFee: "Gestión",
  fine: "Multa",
  extra_activity: "Actividad",
  extra_savings: "Ahorro extra",
};

export function PaymentDue({
  due,
  today,
}: {
  due: Pick<DueGroup, "overdue" | "dueDay" | "composition" | "total">;
  today: string;
}) {
  const date = due.dueDay;
  return (
    <Card>
      <Eyebrow>
        {due.overdue
          ? "Pagos atrasados"
          : date === today
            ? "Vence hoy"
            : date
              ? "Vence el " + longDay(date, today)
              : "Pendiente"}
      </Eyebrow>
      <Row style={{justifyContent:"space-between"}}>
        <View style={{flex:1}}><BigMoney value={due.total} size={36} /></View>
        {!due.overdue && date && <SomaMascot pose="calendar" size={62} />}
      </Row>
      {due.composition.map((part) => (
        <Row key={part.key}>
          <Dot color={part.color} />
          <Text style={[s.text, { flex: 1 }]}>{part.label}</Text>
          <Text style={s.label}>{money(part.amount)}</Text>
        </Row>
      ))}
      <Text style={s.small}>
        {due.overdue
          ? "Incluye solo cargos vencidos y sus multas."
          : "Este importe corresponde a un solo vencimiento."}
      </Text>
    </Card>
  );
}

export function ReceiptRow({ receipt: r, expanded = false }: { receipt: Receipt; expanded?: boolean }) {
  const [open, toggle] = useState(expanded);
  const [label, note] = receiptStatus(r);
  const color =
    confirmedPayment(r)
      ? brand.forest
      : r.status === "dismissed"
        ? "#9B3B21"
        : "#815711";
  const icon =
    confirmedPayment(r)
      ? "checkmark-circle-outline"
      : r.status === "dismissed"
        ? "alert-circle-outline"
        : r.status === "applied"
          ? "information-circle-outline"
          : "time-outline";
  const stamp = new Date(r.received_at).toLocaleString("es-EC", {
    timeZone: "America/Guayaquil",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <View style={{ gap: 8 }}>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => toggle(!open)}
        style={[s.row, { minHeight: 52 }]}
      >
        <Ionicons name={icon} size={25} color={color} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.label, { color }]}>{label}</Text>
          <Text style={s.small}>{stamp}</Text>
        </View>
        {!!(r.unassigned || r.personal) && (
          <Text style={s.label}>{money(r.unassigned || r.personal || 0)}</Text>
        )}
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={brand.muted} />
      </Tap>
      {open && (
        <View style={{ gap: 10, backgroundColor: brand.paper, borderRadius: 16, padding: 14 }}>
          {confirmedPayment(r) ? <SomaMascot pose="ok" size={64} /> :
            r.status === "review" || r.status === "processing" ? <SomaMascot pose="review" size={64} /> : null}
          {r.detected != null && (
            <Row>
              <Text style={[s.text, { flex: 1 }]}>Monto leído en la imagen</Text>
              <Text style={s.label}>{money(r.detected)}</Text>
            </Row>
          )}
          {r.personal != null && (
            <Row>
              <Text style={[s.label, { flex: 1 }]}>Abono a tus cargos</Text>
              <Text style={s.label}>{money(r.personal)}</Text>
            </Row>
          )}
          {r.items?.map((item) => (
            <View key={item.concept}>
            <Row>
              <Text style={[s.text, { flex: 1 }]}>
                {concepts[item.concept] ?? "Otro cargo"}
              </Text>
              <Text style={s.text}>{money(item.amount)}</Text>
            </Row>
            {item.fine > 0 && <FineReceipt fine={item.fine} base={item.amount - item.fine} />}
            </View>
          ))}
          {!!r.unassigned && (
            <Row>
              <Text style={[s.label, { flex: 1 }]}>Sin asignar</Text>
              <Text style={s.label}>{money(r.unassigned)}</Text>
            </Row>
          )}
          {r.detected != null && r.detected !== r.personal && (
            <Text style={s.small}>
              El monto leído es una estimación. Solo el abono confirmado reduce tu saldo.
            </Text>
          )}
          <Text style={s.text}>{note}</Text>
        </View>
      )}
    </View>
  );
}

export function ReceiptList({ history }: { history: Receipt[] }) {
  const [limit, show] = useState(1);
  if (!history.length) return null;
  return (
    <>
      <View style={s.divider} />
      <Eyebrow>Envíos desde la app</Eyebrow>
      {history.slice(0, limit).map((r) => (
        <ReceiptRow receipt={r} key={r.id} />
      ))}
      {history.length > 1 && (
        <GhostButton
          label={limit >= history.length ? "Mostrar solo el último" : "Ver más envíos"}
          onPress={() => show(limit >= history.length ? 1 : limit + 5)}
        />
      )}
    </>
  );
}
