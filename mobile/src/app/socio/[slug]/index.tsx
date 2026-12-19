import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../../../brand";
import { useMemberGroup } from "../../../member/useMemberGroup";
import { daysBetween, longDay, money, monthShort, plural } from "../../../member/format";
import { Bar, BigMoney, Card, Dot, Eyebrow, Hero, Row, Screen, s as ui } from "../../../member/ui";
import { ErrorBanner, OfflineBanner, Loading } from "../../../member/parts";
import { type MemberGroupView } from "../../../member/types";
import { JanuaryCard } from "../../../member/JanuaryCard";
import Tap from "../../../components/Tap";

export default function MemberGroupHome() {
  const { data, savedAt, error, refreshing, refresh } = useMemberGroup();
  if (!data) return <Loading error={error} onRetry={refresh} />;
  return (
    <GroupOverview data={data} savedAt={savedAt} error={error} refreshing={refreshing} refresh={refresh} />
  );
}

function GroupOverview({
  data,
  savedAt,
  error,
  refreshing,
  refresh,
}: {
  data: MemberGroupView;
  savedAt: number | null;
  error: string;
  refreshing: boolean;
  refresh: () => void;
}) {
  const overdue = data.due.overdueTotal > 0;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ErrorBanner text={error} />
      <OfflineBanner savedAt={savedAt} />
      <View style={{ gap: 3 }}>
        <Eyebrow>Ciclo {data.group.cycleYear}</Eyebrow>
        <Text accessibilityRole="header" style={ui.title}>
          {data.group.name}
        </Text>
      </View>
      {overdue && <OverdueCard data={data} />}
      {data.closeout ? <CloseoutCard data={data} /> : <SavingsHero data={data} />}
      {data.january && data.january.pending > 0 && data.today.slice(0, 7) <= data.january.period && !overdue ? (
        <JanuaryCard data={data} link />
      ) : data.due.next ? (
        <NextPayment data={data} />
      ) : !overdue && !data.closeout ? (
        <Tap accessibilityRole="button" onPress={() => router.navigate(`/socio/${data.group.slug}/pagos`)}>
          <Card style={{ backgroundColor: "#E9F1EA" }}>
            <Row>
              <Ionicons name="checkmark-circle" size={26} color={brand.forest} />
              <View style={{ flex: 1 }}>
                <Text style={ui.label}>Estás al día</Text>
                <Text style={ui.text}>Sin pagos pendientes</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={brand.forest} />
            </Row>
          </Card>
        </Tap>
      ) : null}
      <LoanBrief data={data} />
      {data.closeout && <SavingsHero data={data} />}
    </Screen>
  );
}

function Details({ label, children }: { label: string; children: React.ReactNode }) {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[ui.row, { minHeight: 48 }]}
      >
        <Text style={[ui.label, { flex: 1, color: brand.forest }]}>{label}</Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={brand.forest} />
      </Tap>
      {expanded && children}
    </>
  );
}

function CloseoutCard({ data }: { data: MemberGroupView }) {
  const c = data.closeout!;
  return (
    <>
      <Hero>
        <Eyebrow light>Tu cierre del año {c.year}</Eyebrow>
        <Text style={ui.heroText}>Te corresponden</Text>
        <BigMoney value={c.entitlement} light size={48} />
        <View style={{ marginTop: 8 }}>
          <Bar pct={c.deliveredPct} />
        </View>
        <Text style={ui.heroText}>
          {c.remaining > 0 ? (
            <>
              Falta entregarte{" "}
              <Text style={{ fontWeight: "800", color: "#FFFFFF" }}>{money(c.remaining)}</Text>
            </>
          ) : (
            "Ya recibiste todo lo que te corresponde."
          )}
        </Text>
      </Hero>
      <Card style={{ paddingVertical: 6 }}>
        <Details label="Desglose del cierre">
          {c.lines.map((line, index) => (
            <View key={line.key} style={{ gap: 10 }}>
              {index > 0 ? <View style={ui.divider} /> : null}
              <Row style={{ justifyContent: "space-between" }}>
                <Row style={{ flex: 1 }}>
                  <Dot color={line.color} />
                  <Text style={ui.label}>{line.label}</Text>
                </Row>
                <Text style={ui.amount}>{money(line.amount)}</Text>
              </Row>
            </View>
          ))}
          {c.interestLines.length ? (
            <View style={st.why}>
              <Text style={[ui.label, { color: brand.forest }]}>¿Por qué recibes ese interés?</Text>
              {c.interestLines.map((text, i) => (
                <Text key={i} style={ui.text}>
                  {text}
                </Text>
              ))}
            </View>
          ) : null}
        </Details>
      </Card>
    </>
  );
}

function SavingsHero({ data }: { data: MemberGroupView }) {
  const { savings } = data;
  return (
    <Hero dots={false}>
      <Row style={{ flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1, flexBasis: 175, gap: 4 }}>
          <Eyebrow light>{data.closeout ? "Ahorro del ciclo" : "Tu ahorro"}</Eyebrow>
          <BigMoney value={savings.saved} light size={38} />
          {savings.target > 0 && <Text style={ui.heroText}>Meta de {money(savings.target)}</Text>}
        </View>
        {savings.target > 0 && <Jar pct={savings.pct} />}
      </Row>
      {savings.agasajo > 0 && (
        <Row style={{ flexWrap: "wrap", marginTop: 6 }}>
          <Text style={st.legend}>Cuotas {money(savings.fee)}</Text>
          <Text style={st.legend}>Agasajo {money(savings.agasajo)}</Text>
        </Row>
      )}
    </Hero>
  );
}

/** La vasija de marca: se llena con lo ahorrado frente a lo de todo el ciclo. */
function Jar({ pct }: { pct: number }) {
  return (
    <View style={st.jarWrap} accessibilityLabel={`Llevas el ${pct} % de tu ahorro del ciclo`}>
      <View style={st.jarLid} />
      <View style={st.jar}>
        <View style={[st.jarFill, { height: `${Math.min(100, Math.max(0, pct))}%` }]} />
        <Text style={st.jarText}>{pct}%</Text>
      </View>
    </View>
  );
}

function OverdueCard({ data }: { data: MemberGroupView }) {
  const { due } = data;
  const list = due.groups.find((group) => group.overdue)?.composition ?? [];
  return (
    <Card style={{ borderWidth: 1, borderColor: "#F2C4BC", gap: 6 }}>
      <Tap
        accessibilityRole="button"
        accessibilityHint="Abrir pagos atrasados"
        onPress={() => router.navigate(`/socio/${data.group.slug}/pagos`)}
      >
        <Row>
          <Ionicons name="alert-circle" size={22} color="#B42318" />
          <Text style={[ui.label, { flex: 1, color: "#B42318" }]}>Pago atrasado</Text>
          <Ionicons name="chevron-forward" size={20} color={brand.muted} />
        </Row>
        <BigMoney value={due.overdueTotal} size={36} />
        {due.overdueFines > 0 && <Text style={ui.text}>Incluye {money(due.overdueFines)} de multa</Text>}
      </Tap>
      {due.finePerDay > 0 && (
        <View style={st.warn}>
          <Ionicons name="trending-up" size={18} color="#B42318" />
          <Text style={st.warnText}>La multa sube {money(due.finePerDay)} cada día</Text>
        </View>
      )}
      {list.length > 0 && (
        <Details label="Ver desglose">
          {list.map((part) => (
            <Row key={part.key}>
              <Dot color={part.color} />
              <Text style={[ui.text, { flex: 1 }]}>{part.label}</Text>
              <Text style={ui.label}>{money(part.amount)}</Text>
            </Row>
          ))}
        </Details>
      )}
    </Card>
  );
}

function NextPayment({ data }: { data: MemberGroupView }) {
  const { due, today } = data;
  if (!due.next) return null;
  const [, m, d] = due.next.dueDay.split("-").map(Number);
  const days = daysBetween(today, due.next.dueDay);
  return (
    <Tap accessibilityRole="button" onPress={() => router.navigate(`/socio/${data.group.slug}/pagos`)}>
      <Card>
        <Eyebrow>Tu próximo pago</Eyebrow>
        <Row style={{ gap: 16 }}>
          <View style={st.tile}>
            <Text style={st.tileMonth}>{monthShort(m - 1).toUpperCase()}</Text>
            <Text style={st.tileDay}>{d}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <BigMoney value={due.next.total} size={32} />
            <Text style={ui.text}>Vence el {longDay(due.next.dueDay, today)}</Text>
            <Row style={{ gap: 8, marginTop: 4, flexWrap: "wrap" }}>
              {days >= 0 ? (
                <View style={[st.when, days <= 3 && st.whenSoon]}>
                  <Text style={[st.whenText, days <= 3 && st.whenSoonText]}>
                    {days === 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`}
                  </Text>
                </View>
              ) : null}
              <Text style={ui.small}>{plural(due.next.count, "valor por pagar", "valores por pagar")}</Text>
            </Row>
          </View>
        </Row>
      </Card>
    </Tap>
  );
}

function LoanBrief({ data }: { data: MemberGroupView }) {
  const active = data.loans.filter((loan) => loan.remaining > 0);
  const loan = active[0];
  if (!loan) return null;
  return (
    <Tap accessibilityRole="button" onPress={() => router.navigate(`/socio/${data.group.slug}/prestamo`)}>
      {active.length > 1 ? (
        <Card>
          <Row>
            <Text style={[ui.label, { flex: 1 }]}>{active.length} préstamos activos</Text>
            <Ionicons name="chevron-forward" size={20} color={brand.forest} />
          </Row>
          <Text style={ui.text}>Ver saldos y cuotas de cada préstamo</Text>
        </Card>
      ) : (
        <Card>
          <Row style={{ justifyContent: "space-between" }}>
            <Eyebrow>Tu préstamo</Eyebrow>
            <Text style={[ui.small, { fontWeight: "700" }]}>{loan.progress}% devuelto</Text>
          </Row>
          <Bar pct={loan.progress} color="#2F5FA8" track="#E6ECF5" />
          <Row style={{ justifyContent: "space-between" }}>
            <Text style={ui.text}>Capital por devolver</Text>
            <Text style={ui.amount}>{money(loan.capitalLeft)}</Text>
          </Row>
          {loan.interestLeft > 0 ? (
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={ui.text}>Interés por pagar</Text>
              <Text style={ui.amount}>{money(loan.interestLeft)}</Text>
            </Row>
          ) : null}
        </Card>
      )}
    </Tap>
  );
}

const st = StyleSheet.create({
  legend: { color: "rgba(255,255,255,0.9)", fontSize: 14 },
  jarWrap: { alignItems: "center", width: 82 },
  jarLid: {
    width: 48,
    height: 12,
    borderRadius: 4,
    backgroundColor: "#C8A6E8",
    marginBottom: -2,
    zIndex: 1,
    borderWidth: 2,
    borderColor: "#F6F5F0",
  },
  jar: {
    width: 80,
    height: 82,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: "#F6F5F0",
    backgroundColor: "rgba(255,255,255,0.12)",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  jarFill: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#6FCF97",
  },
  jarText: {
    fontWeight: "800",
    fontSize: 19,
    color: brand.forestDeep,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 5,
  },
  warn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FDECEA",
    borderRadius: 14,
    padding: 10,
  },
  warnText: { flex: 1, color: "#B42318", fontWeight: "700", fontSize: 14 },
  why: { backgroundColor: brand.paper, borderRadius: 16, padding: 12, gap: 6 },
  when: { backgroundColor: brand.goldWash, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  whenText: { color: "#7A5B14", fontWeight: "700", fontSize: 13 },
  whenSoon: { backgroundColor: "#FDECEA" },
  whenSoonText: { color: "#B42318" },
  tile: {
    width: 72,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: brand.line,
    alignItems: "center",
  },
  tileMonth: {
    width: "100%",
    textAlign: "center",
    backgroundColor: brand.forest,
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
    paddingVertical: 4,
  },
  tileDay: {
    fontFamily: display,
    fontSize: 30,
    color: brand.ink,
    paddingVertical: 6,
  },
});
