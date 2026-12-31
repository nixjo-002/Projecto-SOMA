import { duesForPeriod, paymentsForPeriod } from "../../../member/paymentPeriods";
import { NoticeDetail } from "../../../member/NoticeDetail";
import { FineReceipt } from "../../../member/FineReceipt";
import { FineLinks } from "../../../member/LoanFine";
import { SomaMascot } from "../../../components/SomaMascot";
import { MemberReceipts } from "../../../member/MemberReceipts";
import React, { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../../../brand";
import { useMemberGroup } from "../../../member/useMemberGroup";
import { longDay, money, monthLong, monthShort, periodName, shortDay } from "../../../member/format";
import { BigMoney, Eyebrow, Card, Dot, Empty, Row, Screen, s as ui } from "../../../member/ui";
import { ErrorBanner, OfflineBanner, Loading, STATE_COLOR, STATE_LABEL } from "../../../member/parts";
import { type ChargeLine, type MemberGroupView, type MonthState } from "../../../member/types";
import Tap from "../../../components/Tap";

// Pagos: su año mes a mes, lo que falta pagar (atrasado primero, cada multa explicada) y lo pagado.
export default function MemberPayments() {
  const { payment } = useLocalSearchParams<{ payment?: string }>();
  return <PaymentScreen key={payment || "overview"} initialTab={payment ? "paid" : "due"} />;
}

function PaymentScreen({ initialTab }: { initialTab: "paid" | "due" }) {
  const { data, savedAt, error, refreshing, refresh } = useMemberGroup();
  const receiptRefresh = React.useRef<(() => Promise<void>) | null>(null);
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState(initialTab);
  const [expanded, setExpanded] = useState(false);
  const [month, setMonth] = useState<number | null>(null);
  if (!data) return <Loading error={error} onRetry={refresh} />;
  const period = month === null ? undefined : data.months[month]?.period;
  const groups = duesForPeriod(data.due.groups, period);
  const january = data.january;
  const splitJanuary = january && january.pending > 0 && !data.due.overdueTotal &&
    data.due.groups.filter(group => group.lines.some(line => line.period === january.period)).length > 1;
  return (
    <Screen refreshing={refreshing || checking} onRefresh={() => {
      void refresh();
      if (!data.selectedAccount && receiptRefresh.current && !checking) {
        setChecking(true);
        void receiptRefresh.current().finally(() => setChecking(false));
      }
    }}>
      <ErrorBanner text={error} />
      <OfflineBanner savedAt={savedAt} />
      {tab === "paid" && !period && !data.selectedAccount && <NoticeDetail group={data.group.id} area="pagos" />}
      <View style={st.segment} accessibilityRole="tablist">
        {(["due", "paid"] as const).map((key) => (
          <Tap key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={[st.segmentItem, tab === key && st.segmentActive]}>
            <Text style={[st.segmentText, tab === key && { color: brand.ink }]}>{key === "due" ? "Por pagar" : "Pagados"}</Text>
          </Tap>
        ))}
      </View>
      <Tap accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
        style={[ui.row, { minHeight: 48, paddingHorizontal: 6 }]}>
        <Ionicons name="calendar-outline" size={22} color={brand.forest} />
        <Text style={[ui.label, { flex: 1 }]}>Calendario de pagos · {data.year}</Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={brand.forest} />
      </Tap>
      {expanded && <YearCard data={data} selected={month} onSelect={(i) => setMonth(month === i ? null : i)} />}
      {period && (
        <Tap accessibilityRole="button" accessibilityLabel="Quitar filtro de mes" onPress={() => setMonth(null)}
          style={[ui.row, { minHeight: 48, paddingHorizontal: 12, backgroundColor: brand.goldWash, borderRadius: 16 }]}>
          <Text style={[ui.label, { flex: 1 }]}>{tab === "paid" ? "Abonos de" : "Cargos de"} {periodName(period)}</Text>
          <Text style={[ui.small, { color: brand.forest }]}>Ver todo</Text>
          <Ionicons name="close-circle" color={brand.forest} size={20} />
        </Tap>
      )}
      {tab === "due" && splitJanuary && (!period || period === january.period) && (
        <Text style={ui.text}>Enero suma {money(january.pending)} en varios vencimientos, incluido el adelanto de diciembre.</Text>
      )}
      {tab === "due" && (
        groups[0] ? (
          <DueCard group={groups[0]} today={data.today} offline={!!savedAt} first />
        ) : period ? <Text style={ui.text}>Sin cargos pendientes de {periodName(period)}.</Text> : <Empty pose="ok" title="Estás al día" text="No tienes pagos pendientes en este grupo." />
      )}
      {tab === "paid" && <PaidList data={data} period={period} />}
      {!data.selectedAccount && <MemberReceipts refreshRef={receiptRefresh} key={data.group.id} data={data} refresh={refresh} />}
      {tab === "due" && groups.slice(1).map(group => (
        <DueCard key={group.key} group={group} today={data.today} offline={!!savedAt} />
      ))}
    </Screen>
  );
}

function YearCard({ data, selected, onSelect }: { data: MemberGroupView; selected: number | null; onSelect: (index: number) => void }) {
  const counted = data.months.filter((m) => m.state !== "none");
  const ok = counted.filter((m) => m.state === "paid").length;
  const states = Array.from(new Set(counted.map((m) => m.state))) as MonthState[];
  const detail = selected === null ? null : data.months[selected];
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Text style={ui.title}>Tu año {data.year}</Text>
        <Text style={[ui.small, { fontWeight: "700" }]}>{ok} de {counted.length} meses al día</Text>
      </Row>
      <View style={st.grid}>
        {data.months.map((m) => (
          <Tap
            key={m.period}
            accessibilityRole="button"
            accessibilityLabel={`${monthLong(m.index)}: ${STATE_LABEL[m.state]}`}
            accessibilityState={{ selected: selected === m.index }}
            onPress={() => onSelect(m.index)}
            style={[st.month, selected === m.index && { borderColor: brand.forest, borderWidth: 2 }]}
          >
            <Text style={st.monthText}>{monthShort(m.index)}</Text>
            <View style={[st.monthBar, { backgroundColor: STATE_COLOR[m.state] }]} />
          </Tap>
        ))}
      </View>
      <View style={st.legend}>
        {states.map((state) => (
          <Row key={state} style={{ gap: 6 }}>
            <Dot color={STATE_COLOR[state]} />
            <Text style={ui.small}>{STATE_LABEL[state]}</Text>
          </Row>
        ))}
      </View>
      {detail ? (
        <View style={st.detail}>
          <Text style={ui.label}>{periodName(detail.period).replace(/^./, (c) => c.toUpperCase())}</Text>
          {detail.lines.length === 0 ? <Text style={ui.text}>Este mes no tiene valores.</Text> : null}
          {detail.lines.map((line) => (
            <View key={line.id} style={{ gap: 4 }}>
              <Row>
                <Dot color={line.color} />
                <Text style={[ui.text, { flex: 1 }]}>{line.label}</Text>
                {line.status === "paid" ? (
                  <>
                    <Text style={ui.label}>{money(line.paid)}</Text>
                    <Ionicons name="checkmark-circle" size={18} color="#2E7D4F" accessibilityLabel="pagado" />
                  </>
                ) : (
                  <Text style={[ui.label, { color: line.status === "overdue" ? "#B42318" : brand.forest }]}>{line.status === "overdue" ? "Vencido" : "Pendiente"} {money(line.pending)}</Text>
                )}
              </Row>
              {line.status !== "paid" && line.paid > 0 && (
                <Text style={ui.small}>Abonado {money(line.paid)} de {money(line.amount)}</Text>
              )}
              {!!line.finePaid && <FineReceipt fine={line.finePaid} base={line.paid} />}
              {!!line.finePending && <Text style={ui.small}>El saldo incluye {money(line.finePending)} de multa.</Text>}
            </View>
          ))}
        </View>
      ) : (
        <Text style={ui.small}>Elige un mes para filtrar los cargos y pagos.</Text>
      )}
    </Card>
  );
}

// En un grupo con fecha, la fecha ya está en el título: cada número en un solo lugar.
function LineRow({ line, showDue }: { line: ChargeLine; showDue: boolean }) {
  return (
    <View style={st.line}>
      <View style={[st.tag, { backgroundColor: line.color }]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label}>{line.label}</Text>
        <Text style={ui.small}>
          {periodName(line.period)}
        </Text>
        {line.partial && <Text style={[ui.small, { color: brand.forest, fontWeight: "700" }]}>
          {line.applied != null && line.original != null
            ? `Abonado ${money(line.applied)} de ${money(line.original)}`
            : "Abono parcial"}
        </Text>}
        {line.fine > 0 ? <Text style={ui.small}>Sin multa {money(line.pendingBase)}</Text> : showDue && line.daysOverdue > 0 && line.concept !== "fine" ? (
          <Text style={ui.small}>Venció el {shortDay(line.dueDay)} · sin multa</Text>
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        {line.partial && <Text style={ui.small}>Falta</Text>}
        <Text style={ui.amount}>{money(line.amount)}</Text>
      </View>
    </View>
  );
}

function DueCard({ group, today, offline, first }: {
  group: ReturnType<typeof duesForPeriod>[number]; today: string; offline: boolean; first?: boolean;
}) {
  const title = group.overdue ? "Pagos atrasados" : group.dueDay === today ? "Vence hoy"
    : group.dueDay ? "Vence el " + longDay(group.dueDay, today) : "Pendiente";
  return (
    <Card style={group.overdue ? { borderWidth: 1.5, borderColor: "#F2C4BC" } : undefined}>
      <Row>
        {group.overdue && <Ionicons name="alert-circle" size={22} color="#C2412D" />}
        <View style={{ flex: 1, gap: 6 }}>
          <Eyebrow>{title}</Eyebrow>
          {first && <BigMoney value={group.total} size={36} />}
        </View>
        {first ? !group.overdue && <SomaMascot pose="calendar" size={62} /> : <Text style={st.total}>{money(group.total)}</Text>}
      </Row>
      {group.lines.map(line => (
        <View key={line.id}>
          <LineRow line={line} showDue={group.overdue} />
          {(line.fine > 0 || line.concept === "fine") && <FineLinks lines={[line]} today={today} offline={offline} compact />}
        </View>
      ))}
    </Card>
  );
}

function PaidList({ data, period }: { data: MemberGroupView; period?: string }) {
  const payments = paymentsForPeriod(data.paid, period);
  if (period && !payments.length) return <Text style={ui.text}>Sin pagos aplicados a {periodName(period)}.</Text>;
  if (data.paid.length === 0) return <Empty pose="notebook" title="Todavía no hay pagos" text="Aquí verás cada pago que registres." />;
  return (
    <>
      {payments.map((group) => (
        <Card key={group.key}>
          <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <Row style={{ flex: 1 }}>
              <Ionicons name="checkmark-circle" size={20} color="#2E7D4F" />
              <Text style={[ui.label, { fontWeight: "800", flexShrink: 1 }]}>{group.source === "summary" ? "Acumulado" : group.source === "transfer" ? "Transferencia" : "Pago"}
                {group.day ? ` · ${longDay(group.day, data.today)}` : ` · ${periodName(group.period)}`}</Text>
            </Row>
            <Text style={st.total}>{money(group.total)}</Text>
          </Row>
          {group.receiptTotal != null && <Text style={ui.small}>Parte de un pago de {money(group.receiptTotal)} para varios meses.</Text>}
          {group.source === "summary" && <Text style={ui.small}>Sin detalle de abonos individuales.</Text>}
          {group.lines.map((line) => (
            <View key={line.id} style={st.line}>
              <View style={[st.tag, { backgroundColor: line.color }]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.label}>{line.label}</Text>
                <Text style={ui.small}>
                  {periodName(line.period)}
                  {line.partial ? " · abono" : ""}
                </Text>
                {line.concept === "fine" ? <FineReceipt fine={line.amount} /> : line.fine > 0 ? <FineReceipt fine={line.fine} base={line.amount} /> : null}
              </View>
              <View style={{ alignItems: "flex-end" }}>
                {line.fine > 0 && <Text style={ui.small}>Sin multa</Text>}
                <Text style={ui.amount}>{money(line.amount)}</Text>
              </View>
            </View>
          ))}
        </Card>
      ))}
    </>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  month: { width: "14.5%", flexGrow: 1, minHeight: 52, borderRadius: 14, backgroundColor: brand.paper, alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderColor: brand.line },
  monthText: { fontSize: 14, fontWeight: "700", color: brand.ink },
  monthBar: { width: 22, height: 4, borderRadius: 2 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  detail: { backgroundColor: brand.paper, borderRadius: 16, padding: 12, gap: 8 },
  segment: { flexDirection: "row", backgroundColor: "#E8E5DA", borderRadius: 18, padding: 4 },
  segmentItem: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  segmentActive: { backgroundColor: "#FFFFFF", elevation: 1 },
  segmentText: { fontSize: 16, fontWeight: "700", color: brand.muted },
  line: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  tag: { width: 6, alignSelf: "stretch", borderRadius: 3 },
  total: { fontFamily: display, fontSize: 20, color: brand.ink, flexShrink: 0, marginLeft: 10 },
});
