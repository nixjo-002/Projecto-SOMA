import { createListMemory, useListPosition } from "../components/listMemory";
import { currentRevision } from "../offline/freshness";
import { accessLost } from "./usePanelRead";
import { useGroupRetention, useGroupRows, useGroupVisit } from "./GroupTab";
import { AfterFirstFrame } from "./AfterFirstFrame";
import { TabReads } from "./tabReads";
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useRef, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  AppState,
  RefreshControl,
  ScrollView,
  Text,
  View,
  StyleSheet,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import { FormError, GhostButton, Note, Segmented, Sheet, k as sheetStyles } from "../member/finance/kit";
import { money, periodName, shortDay } from "../member/format";
import { Card, Row, s } from "../member/ui";
import { AdminResults, type ReportScreen } from "../member/GroupResults";
import { MovementHistory } from "./MovementHistory";
import { MemberSheet } from "./NativeCash";
import { ManualPayment } from "./ManualPayment";
import { NativeVouchers } from "./NativeVouchers";
import { forgetCash } from "../offline/store";
import { groupPath } from "../management";
import { ReportOperations, type Operation } from "./ReportOperations";
import { reportMonth, summarize, range, cents, concept, type Report } from "./reports";
import type { MovementSelection } from "./cashMovements";

const dollars = (n: number) => money(n / 100);
const date = (day: string) => shortDay(day) + " " + day.slice(0, 4);
function Amount({ label, value }: { label: string; value: number }) {
  return (
    <Row style={{ gap: 8 }}>
      <Text style={[s.small, st.fill]}>{label}</Text>
      <Text style={s.label}>{money(value)}</Text>
    </Row>
  );
}
function Action({ label, value, onPress }: { label: string; value?: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={st.action}>
      <Text style={[s.label, st.fill]}>{label}</Text>
      {value && <Text style={s.label}>{value}</Text>}
      <Ionicons name="chevron-forward" color={brand.muted} size={18} />
    </Tap>
  );
}
type Tab = "month" | "entries" | "year";
type Panel = ReportScreen | "fines" | "management" | "history" | "ledger" | Operation;
type Props = { slug: string; session: Session; end: () => void; navigate: (path: string) => void };
export function NativeReports({ slug, session, end, navigate }: Props) {
  const { read, preview } = useContext(TabReads);
  const [onEnd] = useState(() => end);
  const path = "manage/groups/" + slug + "/reports/";
  const [data, set] = useState<Report | undefined>(() => preview<Report>(path + "summary", session));
  const [busy, wait] = useState(!data);
  const [error, fail] = useState("");
  const [version, retry] = useState(0);
  const visit = useGroupVisit();
  const go = useRef(navigate);
  useLayoutEffect(() => { go.current = navigate; }, [navigate]);
  const openCloseout = useCallback(() => go.current(groupPath(slug, "reportes") + "&view=closeout"), [slug]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && visit.isVisible()) retry(i => i + 1);
    });
    return () => sub.remove();
  }, [visit]);
  useEffect(() => {
    if (visit.preparing) return;
    let live = true;
    read<Report>(path + "summary", session)
      .then((r) => {
        if (live) { set(r); fail(""); }
      })
      .catch((e) => {
        if (!live) return;
        if (accessLost(e)) set(undefined);
        if (e instanceof ApiError && e.status === 401) onEnd();
        else fail(e.message);
      })
      .finally(() => {
        if (live) {
          wait(false);
        }
      });
    return () => {
      live = false;
    };
  }, [visit, read, session, path, version, onEnd]);
  const refreshData = useCallback((pull: boolean) => {
    wait(pull);
    fail("");
    retry(i => i + 1);
  }, []);
  return (
    <ReportView session={session} slug={slug} end={onEnd} keep={visit.keep} pauseOnScroll={visit.pauseOnScroll} openCloseout={openCloseout}
      data={data} busy={busy} error={error} version={version} refreshData={refreshData} />
  );
}

type ReportViewProps = Omit<Props, "navigate"> & {
  keep: (allowed: boolean) => void;
  pauseOnScroll: () => void;
  openCloseout: () => void;
  data?: Report;
  busy: boolean;
  error: string;
  version: number;
  refreshData: (pull: boolean) => void;
};

function Charges({ children }: { children: React.ReactNode }) {
  return useGroupRows() ? children : null;
}

function LowerReport({ children }: { children: React.ReactNode }) {
  return useGroupVisit().preparing ? null : <AfterFirstFrame>{children}</AfterFirstFrame>;
}

const ReportView = memo(function ReportView({
  session, slug, end: onEnd, keep, pauseOnScroll, openCloseout, data, busy, error, version, refreshData,
}: ReportViewProps) {
  const path = "manage/groups/" + slug + "/reports/";
  const [tab, choose] = useState<Tab>("month");
  const [month, pick] = useState<number>();
  const positions = useMemo(() => createListMemory(JSON.stringify([session.sessionId, slug])), [session.sessionId, slug]);
  const position = useListPosition(tab, positions);
  const [message, notify] = useState("");
  const [panel, show] = useState<Panel>();
  const [member, open] = useState<{ id: string; tab: "loans" | "history"; name: string }>();
  const [paying, pay] = useState("");
  const [selection, remember] = useState<MovementSelection>();
  const refresh = (pull = false) => {
    refreshData(pull || !data);
    notify("");
  };
  const openedAt = useRef(0);
  const openHistory = (next: "history" | "ledger") => {
    openedAt.current = currentRevision();
    show(next);
  };
  const close = () => show(undefined);
  const changed = (msg: string) => {
    close();
    refresh();
    notify(msg);
    void forgetCash(session.user.id, slug).catch(() => undefined);
  };
  useGroupRetention(keep, !panel && !member && !paying);
  const index = month ?? (data ? reportMonth(data.today, data.year) : 0);
  const annual = tab === "year";
  const period = data ? (annual ? String(data.year) : data.months[index].month) : "";
  const summary = useMemo(() => data && summarize(data, period), [data, period]);
  if (!data || !summary)
    return error ? (
      <View style={st.body}>
        <FormError text={error} />
        <GhostButton label="Volver a consultar" onPress={() => refresh()} />
      </View>
    ) : (
      <ActivityIndicator style={st.fill} color={brand.forest} />
    );
  const current = data.months[index];
  const admin = summary.admin;
  const startLedger = () => {
    remember({ category: "Todos", query: "", selected: "", range: range(current.month) });
    openHistory("ledger");
  };
  const paid = () => {
    pay("");
    open(undefined);
    changed("Pago registrado.");
  };
  return (
    <>
      <View style={st.tabs}>
        <Segmented<Tab>
          value={tab}
          onChange={(v) => {
            choose(v);
            notify("");
          }}
          options={[
            { value: "month", label: "Resumen" },
            { value: "entries", label: "Movimientos" },
            { value: "year", label: "Año" },
          ]}
        />
      </View>
      <ScrollView
        key={tab}
        {...position}
        onScroll={event => { position.onScroll(event); pauseOnScroll(); }}
        contentContainerStyle={st.body}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => refresh(true)} />}
      >
        {!!error && (
          <>
            <FormError text={"Ves la última consulta. " + error} />
            <GhostButton label="Actualizar" onPress={() => refresh()} />
          </>
        )}
        {!!message && <Note>{message}</Note>}
        {tab === "month" && (
          <View style={st.hero}>
            <Text style={st.light}>Saldo esperado en Caja · {date(data.today)}</Text>
            <Text style={st.big}>{money(data.physical)}</Text>
            <Text style={st.light}>Capital sin gestión · {money(data.capital)}</Text>
            <Tap accessibilityRole="button" onPress={() => show("cash")} style={st.check}>
              <Ionicons name="checkmark-circle-outline" color="white" size={21} />
              <Text style={[st.light, { fontWeight: "700" }]}>Comprobar saldo</Text>
            </Tap>
          </View>
        )}
        {annual ? (
          <Text style={s.title}>Ciclo {data.year}</Text>
        ) : (
          <Row style={{ justifyContent: "space-between" }}>
            <Tap
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              disabled={!index}
              style={st.arrow}
              onPress={() => pick(index - 1)}
            >
              <Ionicons name="chevron-back" size={22} color={index ? brand.forest : brand.line} />
            </Tap>
            <Text style={s.title}>{periodName(current.month)}</Text>
            <Tap
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              disabled={index === 11}
              style={st.arrow}
              onPress={() => pick(index + 1)}
            >
              <Ionicons name="chevron-forward" size={22} color={index === 11 ? brand.line : brand.forest} />
            </Tap>
          </Row>
        )}
        {tab !== "entries" && (
          <Charges>
            <Card style={st.gap}>
              <Text style={s.label}>{annual ? "Cargos del año" : "Cargos del mes"}</Text>
              {!summary.billed ? (
                <Text style={s.small}>Sin cargos registrados.</Text>
              ) : (
                <>
                  <Row style={{ gap: 12 }}>
                    <View style={[st.fill, { gap: 4 }]}>
                      <Text style={s.small}>Cubierto</Text>
                      <Text adjustsFontSizeToFit numberOfLines={1} style={s.title}>
                        {dollars(summary.paid)}
                      </Text>
                    </View>
                    <View style={[st.fill, { gap: 4, alignItems: "flex-end" }]}>
                      <Text style={s.small}>Pendiente</Text>
                      <Text adjustsFontSizeToFit numberOfLines={1} style={s.title}>
                        {dollars(summary.billed - summary.paid)}
                      </Text>
                    </View>
                  </Row>
                  <View style={st.track}>
                    <View
                      style={{
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: brand.forest,
                        width: `${Math.min(100, (100 * summary.paid) / summary.billed)}%`,
                      }}
                    />
                  </View>
                  {Array.from(summary.byConcept, ([key, row]) => (
                    <Row key={key}>
                      <Text style={[s.small, st.fill]}>{key}</Text>
                      <Text style={s.label}>
                        {dollars(row.paid)} de {dollars(row.billed)}
                      </Text>
                    </Row>
                  ))}
                  <Text style={s.small}>Incluye abonos recibidos en otras fechas y pagos con ahorro.</Text>
                </>
              )}
            </Card>
            {admin && (
              <Action
                label="Gestión · transferido"
                value={dollars(admin.sent)}
                onPress={() => show("management")}
              />
            )}
            {summary.penalty > 0 && (
              <Action label="Multas cobradas" value={dollars(summary.penalty)} onPress={() => show("fines")} />
            )}
          </Charges>
        )}
        <LowerReport>
          <Card style={st.gap}>
            <Text style={s.label}>Caja por fecha de movimiento</Text>
            <Amount label="Saldo inicial" value={summary.opening} />
            <Amount label="Entradas" value={summary.income / 100} />
            <Amount label="Salidas" value={summary.outflow / 100} />
            <Amount label="Saldo final" value={summary.closing} />
            {summary.transferred > 0 && (
              <Text style={s.small}>
                Se aplicaron {dollars(summary.transferred)} de ahorro sin entrada de efectivo.
              </Text>
            )}
            {summary.lent > 0 && <Amount label="Prestado durante el período" value={summary.lent / 100} />}
            {summary.capital > 0 && (
              <Amount
                label={
                  data.coverage.some((r) => r.type === "loan_payment")
                    ? "Cuotas pendientes hoy"
                    : "Capital pendiente hoy"
                }
                value={summary.capital / 100}
              />
            )}
            {!annual && <GhostButton label="Ver movimientos del mes" onPress={startLedger} />}
          </Card>
          {tab === "entries" && (
            <>
              <Row style={{ gap: 10 }}>
                <View style={st.fill}>
                  <GhostButton label="+ Ingreso" onPress={() => show("in")} />
                </View>
                <View style={st.fill}>
                  <GhostButton label="− Salida" onPress={() => show("out")} />
                </View>
              </Row>
              <Action label="Por devolver y responsables" onPress={() => show("recovery")} />
              <Action label="Historial de pagos" onPress={() => openHistory("history")} />
            </>
          )}
          {annual && (
            <>
              {data.after !== 0 && <Note>El saldo cambió en {money(data.after)} después de diciembre.</Note>}
              <Action label="Resultados del grupo" onPress={() => show("summary")} />
              {data.books && <Action label="Origen de los fondos" onPress={() => show("funding")} />}
              {(data.loans || data.coverage.some((r) => r.type.startsWith("loan_"))) && (
                <Action label="Simular intereses" onPress={() => show("simulation")} />
              )}
              <Action
                label={"Cierre del ciclo " + data.year}
                onPress={openCloseout}
              />
            </>
          )}
        </LowerReport>
      </ScrollView>
      {panel === "management" && admin && (
        <Sheet visible listBody fullHeight title="Gestión" subtitle={annual ? period : periodName(period)} onClose={close}>
          <FlatList
            data={admin.receipts}
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            windowSize={5}
            contentContainerStyle={sheetStyles.body}
            ListHeaderComponent={
              <View style={{ gap: sheetStyles.body.gap }}>
                <Amount label="Generado" value={(admin.covered?.billed ?? 0) / 100} />
                <Amount label="Pagado por socios" value={(admin.covered?.paid ?? 0) / 100} />
                <Amount
                  label="Pendiente de socios"
                  value={((admin.covered?.billed ?? 0) - (admin.covered?.paid ?? 0)) / 100}
                />
                <Amount label="Transferido a administración" value={admin.sent / 100} />
                {!!admin.waiting.length && (
                  <Note>
                    {!admin.automatic
                      ? "Transferencia automática desactivada."
                      : !admin.recipient
                        ? "Revisa la cuenta de destino."
                        : admin.recipient}
                  </Note>
                )}
                {admin.waiting.map((r, i) => (
                  <View key={i}>
                    <Amount label={"Sin transferir · " + periodName(r.period)} value={Number(r.total)} />
                    <Text style={s.small}>
                      {admin.automatic && admin.since && r.period >= admin.since && r.cut
                        ? "Corte previsto · " + date(r.cut)
                        : "Sin corte programado"}
                    </Text>
                  </View>
                ))}
                {admin.payouts.map((r, i) => (
                  <Card key={i}>
                    <Text style={s.label}>
                      {r.recipient || "Administración"} · {date(r.day)}
                    </Text>
                    <Amount label={periodName(r.period)} value={Number(r.total)} />
                    <Text style={s.small}>
                      {r.matched ? "Ingreso personal verificado" : "Revisar el ingreso personal"}
                    </Text>
                    <Amount label="Pagado al corte" value={Number(r.paid)} />
                    {cents(r.savings) + cents(r.fund) > 0 && (
                      <>
                        <Amount label="Adelanto de ahorro" value={Number(r.savings)} />
                        <Amount label="Adelanto del fondo" value={Number(r.fund)} />
                        <Amount
                          label="Recuperado"
                          value={(cents(r.savings) + cents(r.fund) - cents(r.outstanding)) / 100}
                        />
                        <Amount label="Por recuperar" value={Number(r.outstanding)} />
                      </>
                    )}
                  </Card>
                ))}
                {!!admin.receipts.length && <Text style={s.label}>Cobros y meses cubiertos</Text>}
              </View>
            }
            renderItem={({ item: r }) => (
                <Amount
                  label={date(r.day) + " · " + periodName(r.period) + (r.via === "savings" ? " · ahorro" : "")}
                  value={Number(r.amount)}
                />
            )}
          />
        </Sheet>
      )}
      {panel === "fines" && (
        <Sheet visible listBody fullHeight title="Multas cobradas" subtitle="Por fecha de cobro" onClose={close}>
          <FlatList
            data={summary.fines}
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            windowSize={5}
            contentContainerStyle={sheetStyles.body}
            ListHeaderComponent={
              <View style={{ gap: sheetStyles.body.gap }}>
                <Amount
                  label={data.destinations?.toFund ? "Al Fondo SOMA" : "En Caja del grupo"}
                  value={summary.penalty / 100}
                />
              </View>
            }
            renderItem={({ item: r }) => (
                <View style={st.gap}>
                  <Amount label={r.member || "Socio"} value={Number(r.amount)} />
                  <Text style={s.small}>
                    {date(r.day)} · {concept(r.concept)} · {r.via === "savings" ? "Ahorro" : "Comprobante"}
                  </Text>
                </View>
            )}
          />
        </Sheet>
      )}
      {(panel === "summary" || panel === "cash" || panel === "funding") && (
        <AdminResults screen={panel} session={session} slug={slug} onClose={close} />
      )}
      {panel === "history" && (
        <Modal visible animationType="slide" onRequestClose={refreshClose}>
          <SafeAreaView style={{ flex: 1, backgroundColor: brand.paper }}>
            <GhostButton label="Volver a Reportes" onPress={refreshClose} />
            <NativeVouchers session={session} slug={slug} end={onEnd} />
          </SafeAreaView>
        </Modal>
      )}
      {panel === "ledger" && !paying && (
        <MovementHistory
          revision={version}
          initial={selection}
          remember={remember}
          message={null}
          today={data.today}
          slug={slug}
          session={session}
          onSessionEnd={onEnd}
          backLabel="Volver a Reportes"
          onClose={refreshClose}
          onMember={(id, tab) => open({ id, tab, name: "Ficha del socio" })}
        >
          {member && (
            <MemberSheet
              row={member}
              session={session}
              slug={slug}
              refreshKey={version}
              onSessionEnd={onEnd}
              onClose={() => open(undefined)}
              onPay={(id) => {
                open(undefined);
                pay(id);
              }}
              onReversed={() => {
                openedAt.current = currentRevision();
                open(undefined);
                refresh();
              }}
            />
          )}
        </MovementHistory>
      )}
      {!!paying && (
        <ManualPayment
          session={session}
          slug={slug}
          member={paying}
          onSessionEnd={onEnd}
          onClose={() => pay("")}
          onDone={paid}
          onSavingsDone={paid}
        />
      )}
      {(panel === "in" || panel === "out" || panel === "simulation" || panel === "recovery") && (
        <ReportOperations
          path={path}
          session={session}
          today={data.today}
          period={period}
          operation={panel}
          close={close}
          done={changed}
          end={onEnd}
        />
      )}
    </>
  );
  function refreshClose() {
    close();
    if (currentRevision() !== openedAt.current) refresh();
  }
});
const st = StyleSheet.create({
  fill: { flex: 1 },
  tabs: { paddingTop: 12, paddingHorizontal: 14 },
  gap: { gap: 9 },
  body: { padding: 16, gap: 12, paddingBottom: 48 },
  hero: { padding: 18, gap: 8, borderRadius: 22, backgroundColor: brand.forestDeep },
  light: { color: "white", fontSize: 15 },
  big: { ...typography.title, color: "white", fontSize: 33 },
  check: { minHeight: 44, alignItems: "center", flexDirection: "row", gap: 8 },
  arrow: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  action: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    padding: 16,
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: brand.surface,
  },
  track: { height: 7, borderRadius: 4, backgroundColor: brand.line },
});
