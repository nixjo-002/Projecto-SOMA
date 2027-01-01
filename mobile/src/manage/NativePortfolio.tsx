import { LoanSheet } from "./LoanSheet";
import { AfterFirstFrame } from "./AfterFirstFrame";
import { accessLost } from "./usePanelRead";
import { useGroupRetention, useGroupRows, useGroupVisit } from "./GroupTab";
import { TabReads } from "./tabReads";
import { memo, useCallback, useContext, useEffect, useState, useMemo, useRef } from "react";
import { ActivityIndicator, Keyboard, TextInput, ScrollView, RefreshControl, FlatList, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { FormError, GhostButton, Note, PrimaryButton, Segmented, Sheet, TextBox } from "../member/finance/kit";
import { money, shortDay, periodName, monthShort } from "../member/format";
import { Card, Row, s } from "../member/ui";
import { FineReceipt } from "../member/FineReceipt";
import { forgetCash } from "../offline/store";
import { ManualPayment } from "./ManualPayment";
import { LoanFundingDetail } from "./LoanFundingDetail";
import { PortfolioEditor } from "./PortfolioEditor";
import { LoanGoals, PortfolioRequests, type Queue } from "./PortfolioRequests";
import { installments, loanStatus, portfolioSearch, type Contract, type Installment, type Portfolio } from "./portfolio";

type Props = { session: Session; slug: string; end: () => void; review?: string | null };
type Tab = "summary" | "calendar" | "requests";
function Due({ row }: { row: Installment }) {
  return (
    <Card>
      <Row>
        <Text style={[s.label, st.fill]}>{periodName(row.period)}</Text>
        <Text style={s.small}>Vence {shortDay(row.due)}</Text>
      </Row>
      {row.lines.map((l) => (
        <View key={l.id} style={{ gap: 5 }}>
          {l.type !== "fine" && (
            <Row>
              <Text style={[s.text, st.fill]}>
                {l.type === "loan_capital" ? "Capital" : l.type === "loan_interest" ? "Interés" : "Cuota"}
              </Text>
              <Text style={s.label}>{l.waived ? "Condonado" : money(l.paid + l.pending)}</Text>
            </Row>
          )}
          {l.paid > 0 && l.pending > 0 && (
            <Text style={s.small}>
              Abono {money(l.paid)} · Faltan {money(l.pending)}
            </Text>
          )}
          {l.fine && (
            <>
              <FineReceipt fine={l.fine.paid} base={l.paid} />
              <FineReceipt fine={l.fine.pending} base={l.pending} pending />
              {l.fine.steps.map((a, i) => (
                <Text key={i} style={s.small}>
                  {a.label} · {a.formula} = {money(a.amount)}
                </Text>
              ))}
            </>
          )}
        </View>
      ))}
      <Row>
        <Text style={s.small}>Cobrado {money(row.paid)}</Text>
        <Text style={[s.label, row.pending > 0 && st.warn]}>
          {row.pending ? "Faltan " + money(row.pending) : "Al día"}
        </Text>
      </Row>
    </Card>
  );
}
export function NativePortfolio({ session, slug, end, review }: Props) {
  const { read, peek, preview } = useContext(TabReads);
  const path = "manage/groups/" + slug + "/portfolio/";
  const [onEnd] = useState(() => end);
  const [tab, choose] = useState<Tab>(review ? "requests" : "summary");
  const [data, set] = useState<Portfolio | undefined>(() => preview<Portfolio>(path + "list", session));
  const [queue, load] = useState<Queue | undefined>(() => preview<Queue>(path + "requests", session));
  const [checkedVisit, checked] = useState<{ number: number; attempt: number }>();
  const [queueError, warn] = useState("");
  const [attempt, retry] = useState(0);
  const [pulling, pull] = useState(false);
  const [refreshing, wait] = useState(false);
  const [error, fail] = useState("");
  const visit = useGroupVisit();
  const [checkedList, confirmList] = useState(-1);
  const checking = checkedList !== visit.number && !peek(path + "list", session);
  const queueBusy = checkedVisit?.number !== visit.number || checkedVisit.attempt !== attempt;
  useEffect(() => {
    if (visit.preparing) return;
    let live = true;
    void read<Portfolio>(path + "list", session)
      .then((d) => {
        if (live) { set(d); fail(""); }
      })
      .catch((e) => {
        if (!live) return;
        if (accessLost(e)) set(undefined);
        if (e instanceof ApiError && e.status === 401) onEnd();
        else fail(e.message);
      })
      .finally(() => {
        if (live) { wait(false); pull(false); confirmList(visit.number); }
      });
    void read<Queue>(path + "requests", session)
      .then((d) => {
        if (live) { load(d); warn(""); }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) onEnd();
        else warn(e.message || "No se pudieron actualizar las solicitudes.");
        if (accessLost(e)) load(undefined);
      }).finally(() => { if (live) checked({ number: visit.number, attempt }); });
    return () => {
      live = false;
    };
  }, [visit, read, session, path, onEnd, attempt]);
  const refreshData = useCallback((fromPull: boolean) => {
    if (fromPull) pull(true);
    wait(true);
    warn("");
    retry(v => v + 1);
  }, []);
  const count = !queueError && queue
    ? queue.requests.filter(r => r.status === "pending").length + queue.changes.length : 0;
  const requests = tab === "requests";
  return (
    <PortfolioView session={session} slug={slug} end={onEnd} review={review} keep={visit.keep}
      data={data} tab={tab} choose={choose} error={error} fail={fail} refreshing={refreshing || checking}
      pulling={pulling} refreshData={refreshData} count={count}
      queue={requests && (!review || !queueBusy) ? queue : undefined}
      queueBusy={requests && queueBusy} queueError={requests ? queueError : ""}
      initial={requests && !attempt ? review : null} />
  );
}

type PortfolioViewProps = Props & {
  keep: (allowed: boolean) => void;
  data?: Portfolio;
  tab: Tab;
  choose: (value: Tab) => void;
  error: string;
  fail: (message: string) => void;
  refreshing: boolean;
  pulling: boolean;
  refreshData: (fromPull: boolean) => void;
  count: number;
  queue?: Queue;
  queueBusy: boolean;
  queueError: string;
  initial?: string | null;
};

const PortfolioView = memo(function PortfolioView({
  session, slug, end: onEnd, review, keep, data, tab, choose, error, fail, refreshing,
  pulling, refreshData, count, queue, queueBusy, queueError, initial,
}: PortfolioViewProps) {
  const path = "manage/groups/" + slug + "/portfolio/";
  const [visited, remember] = useState({ summary: tab === "summary", calendar: tab === "calendar" });
  const [message, notify] = useState("");
  const [selected, select] = useState("");
  const [item, focus] = useState("");
  const [paying, pay] = useState("");
  const [goals, project] = useState(false);
  const [edit, editor] = useState<"new" | "change">();
  const [busy, working] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  const close = useCallback(() => {
    select("");
    focus("");
    pay("");
    editor(undefined);
    fail("");
  }, [fail]);
  const refresh = useCallback((fromPull = false) => {
    refreshData(fromPull);
    close();
    notify("");
  }, [refreshData, close]);
  const done = (text: string) => {
    void forgetCash(session.user.id, slug).catch(() => undefined);
    refresh();
    notify(text);
  };
  const paid = () => done("Caja actualizada.");
  useGroupRetention(keep, !review && !selected && !item && !paying && !goals && !edit && !busy && !dialog && tab !== "requests");
  const all = useMemo(() => visited.calendar && data ? installments(data.lines) : [], [data, visited.calendar]);
  const details = useMemo(() => {
    if (!selected || !data) return [];
    return visited.calendar
      ? all.filter(i => i.loan === selected)
      : installments(data.lines.filter(line => line.loan === selected));
  }, [all, data, selected, visited.calendar]);
  if (!data)
    return error ? (
      <View style={st.body}>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={() => refresh()} />
      </View>
    ) : (
      <ActivityIndicator style={st.fill} color={brand.forest} />
    );
  const loan = data.loans.find((l) => l.id === selected);
  const installment = all.find((i) => i.id === item);
  const overdue = details.filter((i) => i.due < data.today && i.pending > 0);
  const other = details.filter((i) => !overdue.includes(i));
  async function remove() {
    if (!loan || lock.current) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      await api(path + "delete", session, { id: loan.id, revision: loan.revision });
      done("Préstamo eliminado.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onEnd();
      else fail(e instanceof Error ? e.message : "Actualiza la cartera.");
    } finally {
      lock.current = false;
      working(false);
    }
  }
  return (
    <>
      <View style={st.tabs}>
        <Segmented<Tab>
          value={tab}
          onChange={(v) => {
            if (v === tab) return;
            Keyboard.dismiss();
            if (v !== "requests" && !visited[v]) remember({ ...visited, [v]: true });
            choose(v);
            notify("");
          }}
          options={[
            { value: "summary", label: "Cartera" },
            { value: "calendar", label: "Cuotas" },
            { value: "requests", label: "Solicitudes" + (count ? " · " + count : "") },
          ]}
        />
      </View>
      <View style={st.fill}>
        {(["summary", "calendar"] as const).map(page => visited[page] && (
          <View key={page} collapsable={false} style={tab === page ? StyleSheet.absoluteFill : st.hidden}
            pointerEvents={tab === page ? "auto" : "none"} accessibilityElementsHidden={tab !== page}
            importantForAccessibility={tab === page ? "auto" : "no-hide-descendants"}>
            <PortfolioList tab={page} data={data} all={page === "calendar" ? all : undefined}
              error={error} hideError={!!error && !!selected} message={message}
              refreshing={refreshing} pulling={pulling} refresh={refresh}
              select={select} focus={focus} editor={editor} project={project} />
          </View>
        ))}
        {tab === "requests" && (
          <ScrollView keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => refresh(true)} />}
            contentContainerStyle={st.body}>
            {!!error && <>
              <FormError text={"Cartera sin actualizar. " + error} />
              <GhostButton label="Reintentar" onPress={() => refresh()} />
            </>}
            {!!queueError && <>
              <FormError text={queueError} />
              <GhostButton label="Reintentar" onPress={() => refresh()} />
            </>}
            {!!message && <Note>{message}</Note>}
            {queue ? (
              <PortfolioRequests
                data={queue}
                blocked={queueBusy || !!queueError || refreshing || !!error}
                session={session}
                end={onEnd}
                slug={slug}
                initial={initial}
                done={done}
              />
            ) : queueError ? null : <ActivityIndicator />}
          </ScrollView>
        )}
      </View>
      {goals && <LoanGoals session={session} end={onEnd} path={path} close={() => project(false)} />}
      {paying ? (
        <ManualPayment
          session={session}
          slug={slug}
          member={paying}
          period={installment?.period}
          onSessionEnd={onEnd}
          onClose={() => pay("")}
          onDone={paid}
          onSavingsDone={paid}
        />
      ) : edit ? (
        <PortfolioEditor
          session={session}
          path={path}
          data={data}
          loan={edit === "change" ? loan : undefined}
          close={() => editor(undefined)}
          end={onEnd}
          done={done}
        />
      ) : installment ? (
        <Sheet visible fullHeight title={installment.name} onClose={close}>
          <Due row={installment} />
          {installment.pending > 0 && (
            <PrimaryButton label="Revisar pago en Caja" onPress={() => pay(installment.member)} />
          )}
          {data.loans.some((l) => l.id === installment.loan) && (
            <GhostButton
              label="Ver préstamo completo"
              onPress={() => {
                select(installment.loan!);
                focus("");
              }}
            />
          )}
        </Sheet>
      ) : (
        loan && (
          <LoanSheet
            title={loan.name}
            subtitle={loanStatus(loan.status) + " · " + money(loan.original) + " · " + loan.rate + " % mensual"}
            busy={busy}
            onClose={close}
          >
            {loan.active && loan.overdue > 0 && (
              <Text style={[s.title, st.warn]}>Vencido · {money(loan.overdue)}</Text>
            )}
            {overdue.map((i) => (
              <Due key={i.id} row={i} />
            ))}
            {loan.regular && (
              <Note>
                Socio suspendido. Mínimo de {money(loan.regular.minimum)} entre todos sus préstamos en{" "}
                {periodName(data.period)}. Pagado {money(loan.regular.paid)}.
              </Note>
            )}
            {details.some((i) => i.pending > 0) && (
              <PrimaryButton label="Revisar pago en Caja" onPress={() => pay(loan.member)} />
            )}
            {other.length > 0 && <Text style={s.label}>Calendario · {loan.months} meses</Text>}
            {other.slice(0, 3).map(i => <Due key={i.id} row={i} />)}
            <AfterFirstFrame>
              {other.slice(3).map((i) => (
                <Due key={i.id} row={i} />
              ))}
              {data.books && (
                <LoanFundingDetail
                  id={loan.id}
                  principal={loan.original}
                  context={{ session, slug, onSessionEnd: onEnd }}
                />
              )}
              {loan.active &&
                (loan.partial ? (
                  <Note>Hay abonos parciales. Completa la cuota para cambiar el plazo.</Note>
                ) : (
                  loan.max > loan.paidCount + 1 && (
                    <GhostButton label="Cambiar plazo" onPress={() => editor("change")} />
                  )
                ))}
              {loan.active && !loan.hasPayments && (
                <GhostButton
                  label="Eliminar préstamo"
                  disabled={busy}
                  onPress={() =>
                    ask({
                      title: "¿Eliminar el préstamo?",
                      tone: "danger",
                      message:
                        loan.name +
                        " · " +
                        money(loan.original) +
                        ". Se eliminarán el préstamo y sus cargos. Esta acción no se puede deshacer.",
                      actions: [
                        { label: "Eliminar préstamo", tone: "danger", onPress: () => void remove() },
                        { label: "Cancelar", tone: "cancel" },
                      ],
                    })
                  }
                />
              )}
              <FormError text={error} />
              <SomaDialog spec={dialog} onClose={() => ask(null)} />
            </AfterFirstFrame>
          </LoanSheet>
        )
      )}
    </>
  );
});

// Cada lista conserva su búsqueda y desplazamiento. Solo se monta tras visitarla.
// Las solicitudes y sus acciones se desmontan al salir de su pestaña.
type ListProps = {
  tab: "summary" | "calendar";
  data: Portfolio;
  all?: Installment[];
  error: string;
  hideError: boolean;
  message: string;
  refreshing: boolean;
  pulling: boolean;
  refresh: (fromPull?: boolean) => void;
  select: (id: string) => void;
  focus: (id: string) => void;
  editor: (mode: "new") => void;
  project: (value: boolean) => void;
};

// La visita cambia al abrir Cartera. Si la lista ya estaba preparada,
// mantener sus props y su ventana virtualizada durante el cambio de pestaña.
function PortfolioList(props: ListProps) {
  const { pauseOnScroll } = useGroupVisit();
  const showControls = useGroupRows();
  const showRows = useGroupRows(showControls);
  return <PortfolioContent {...props} showControls={showControls} showRows={showRows} pauseOnScroll={pauseOnScroll} />;
}

const PortfolioContent = memo(function PortfolioContent({
  tab, data, all, error, hideError, message, showControls, showRows, pauseOnScroll,
  refreshing, pulling, refresh, select, focus, editor, project,
}: ListProps & { showControls: boolean; showRows: boolean; pauseOnScroll: () => void }) {
  const [query, search] = useState("");
  const scroll = useRef<FlatList<Contract | Installment>>(null);
  const searchOffset = useRef(0);
  const input = useRef<TextInput>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  // Con una sola coincidencia la lista no tiene recorrido para subir el resultado.
  // Reservar espacio solo mientras el teclado cubre este buscador.
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", event => {
      if (input.current?.isFocused()) setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  useEffect(() => {
    if (!keyboardHeight) return;
    const frame = requestAnimationFrame(() => {
      scroll.current?.scrollToOffset({ offset: searchOffset.current, animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [keyboardHeight]);
  const searchBox = (
    <TextBox ref={input} value={query} onChangeText={search} placeholder="Buscar socio"
      autoCorrect={false} returnKeyType="search"
      onLayout={event => { searchOffset.current = event.nativeEvent.layout.y; }}
      onBlur={() => setKeyboardHeight(0)} />
  );
  const [history, archive] = useState(false);
  const [current, pick] = useState("");
  const list = useMemo(
    () => tab === "summary"
      ? [...data.loans].sort((a, b) => b.overdue - a.overdue || a.name.localeCompare(b.name))
      : [],
    [data.loans, tab],
  );
  const period = current || data.period;
  const month = Number(period.slice(5, 7));
  const scheduled = useMemo(() => all?.filter(i => i.period === period) ?? [], [all, period]);
  const due = useMemo(() => scheduled.reduce((n, i) => n + Math.round(i.pending * 100), 0) / 100, [scheduled]);
  const findLoans = useMemo(() => portfolioSearch(history ? list : list.filter(l => l.active)), [list, history]);
  const findPayments = useMemo(() => portfolioSearch(scheduled), [scheduled]);
  const shown = useMemo(() => findLoans(query), [findLoans, query]);
  const rows = useMemo(() => findPayments(query), [findPayments, query]);
  return (
    <FlatList<Contract | Installment>
      ref={scroll}
      keyboardDismissMode="on-drag"
      onScroll={pauseOnScroll}
      scrollEventThrottle={100}
      data={showRows ? (tab === "summary" ? shown : rows) : []}
      keyExtractor={entry => entry.id}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      windowSize={5}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => refresh(true)} />}
      contentContainerStyle={[st.body, keyboardHeight > 0 && { paddingBottom: keyboardHeight + 44 }]}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {!!error && !hideError && <>
            <FormError text={"Cartera sin actualizar. " + error} />
            <GhostButton label="Reintentar" onPress={() => refresh()} />
          </>}
          {!!message && <Note>{message}</Note>}
          {tab === "summary" ? (
            <>
              <View style={st.hero}>
                <Text style={st.light}>Intereses cobrados · {data.year}</Text>
                <Text style={st.big}>{data.interest ? money(data.interest.paid) : "Sin datos"}</Text>
                {data.interest && (
                  <Text style={st.light}>Por cobrar en intereses · {money(data.interest.expected)}</Text>
                )}
                <Row style={st.rule}>
                  <View style={st.fill}>
                    <Text style={st.light}>Capital pendiente</Text>
                    <Text style={st.metric}>{money(data.capital)}</Text>
                  </View>
                  <View style={st.fill}>
                    <Text style={st.light}>Disponible</Text>
                    <Text style={st.metric}>{money(data.available)}</Text>
                  </View>
                </Row>
              </View>
              {showControls && <>
                <Row style={{ gap: 10 }}>
                  {data.max > 0 && data.available > 0 && (
                    <View style={{ flex: 2 }}>
                      <PrimaryButton disabled={refreshing || !!error} label="Nuevo préstamo" onPress={() => editor("new")} />
                    </View>
                  )}
                  <View style={st.fill}>
                    <GhostButton
                      label={history ? "Activos" : "Historial"}
                      onPress={() => {
                        archive(!history);
                        search("");
                      }}
                    />
                  </View>
                </Row>
                {!data.max ? (
                  <Text style={s.small}>No hay plazo para nuevas cuotas dentro del ciclo {data.year}.</Text>
                ) : data.available <= 0 ? (
                  <Text style={s.small}>Sin dinero disponible para nuevos préstamos.</Text>
                ) : null}
                {data.books && <GhostButton label="Meta de intereses por socio" onPress={() => project(true)} />}
                {searchBox}
                <Text style={s.label}>
                  {history ? "Todos los préstamos" : "Préstamos activos"} · {shown.length}
                </Text>
                {!shown.length && (
                  <Text style={s.small}>{query ? "No hay coincidencias." : "No hay préstamos para mostrar."}</Text>
                )}
              </>}
            </>
          ) : (
            <>
              <Row>
                <Tap
                  style={st.arrow}
                  accessibilityRole="button"
                  accessibilityLabel="Mes anterior"
                  disabled={month === 1}
                  onPress={() => pick(data.year + "-" + String(month - 1).padStart(2, "0"))}
                >
                  <Ionicons name="chevron-back" size={21} color={month === 1 ? brand.line : brand.forest} />
                </Tap>
                <Text style={s.title}>{periodName(period)}</Text>
                <Tap
                  style={st.arrow}
                  accessibilityRole="button"
                  accessibilityLabel="Mes siguiente"
                  disabled={month === 12}
                  onPress={() => pick(data.year + "-" + String(month + 1).padStart(2, "0"))}
                >
                  <Ionicons name="chevron-forward" size={21} color={month === 12 ? brand.line : brand.forest} />
                </Tap>
              </Row>
              <View style={st.hero}>
                <Text style={st.light}>Pendiente de estas cuotas</Text>
                <Text style={st.big}>{money(due)}</Text>
                <Text style={st.light}>
                  Cobrado en {monthShort(month - 1)} sin multas · {money(data.collections[month - 1])}
                </Text>
              </View>
              <Text style={s.small}>Lo cobrado en Caja incluye abonos a cuotas de otros meses.</Text>
              {!!scheduled.length && searchBox}
              {!rows.length && (
                <Note>{scheduled.length ? "Sin coincidencias." : "No hay cuotas asignadas este mes."}</Note>
              )}
            </>
          )}
        </View>
      }
      renderItem={({ item }) => <PortfolioRow entry={item} today={data.today} period={data.period}
        disabled={refreshing || !!error} select={select} focus={focus} />}
    />
  );
});

const PortfolioRow = memo(function PortfolioRow({ entry, today, period, disabled, select, focus }: {
  entry: Contract | Installment;
  today: string;
  period: string;
  disabled: boolean;
} & Pick<ListProps, "select" | "focus">) {
  if ("original" in entry) {
    const l = entry;
    return (
      <Tap style={st.card} accessibilityRole="button" disabled={disabled} onPress={() => { Keyboard.dismiss(); select(l.id); }}>
        <Row>
          <Text style={[s.label, st.fill]}>{l.name}</Text>
          <Ionicons name="chevron-forward" size={18} color={brand.muted} />
        </Row>
        <Text style={s.small}>
          {money(l.original)} · {l.months} meses · {shortDay(l.start)} de {l.start.slice(0, 4)}
        </Text>
        {l.active ? (
          <>
            <Row>
              <Text style={[s.small, st.fill]}>Capital pendiente</Text>
              <Text style={s.amount}>{money(l.capital)}</Text>
            </Row>
            {l.overdue > 0 ? (
              <Row>
                <Text style={[s.label, st.warn]}>Vencido</Text>
                <Text style={[s.label, st.warn]}>{money(l.overdue)} ›</Text>
              </Row>
            ) : l.next ? (
              <Text style={s.small}>Próximo vencimiento · {shortDay(l.next)}</Text>
            ) : null}
            {l.regular?.owner && (
              <Text style={s.small}>
                Regularización del socio · mínimo {money(l.regular.minimum)} en {periodName(period)}
              </Text>
            )}
          </>
        ) : (
          <Text style={s.label}>{loanStatus(l.status)}</Text>
        )}
      </Tap>
    );
  }
  const r = entry;
  return (
    <Tap style={st.card} accessibilityRole="button" disabled={disabled} onPress={() => { Keyboard.dismiss(); focus(r.id); }}>
      <Row>
        <Text style={[s.label, st.fill]}>{r.name}</Text>
        <Text style={[s.label, r.pending > 0 && r.due < today && st.warn]}>
          {r.pending ? money(r.pending) : "Pagada"}
        </Text>
      </Row>
      <Text style={s.small}>
        {r.pending && r.due < today ? "Venció" : "Vencimiento"} · {shortDay(r.due)} · Cobrado{" "}
        {money(r.paid)}
      </Text>
      {r.lines.some((l) => l.fine && l.fine.pending > 0) && (
        <Text style={st.warn}>Incluye multa · Ver desglose</Text>
      )}
    </Tap>
  );
});
const st = StyleSheet.create({
  hidden: { ...StyleSheet.absoluteFill, opacity: 0 },
  fill: { flex: 1 },
  tabs: { paddingHorizontal: 14, paddingTop: 12 },
  body: { padding: 16, gap: 12, paddingBottom: 44 },
  card: { padding: 16, gap: 9, borderRadius: 18, backgroundColor: brand.surface },
  hero: { padding: 20, gap: 7, borderRadius: 22, backgroundColor: brand.forestDeep },
  light: { color: "#E0F1E7", fontSize: 14 },
  metric: { color: "white", fontSize: 18, fontWeight: "700" },
  big: { ...typography.title, color: "white", fontSize: 34 },
  rule: { borderTopWidth: 1, borderTopColor: "#FFFFFF40", paddingTop: 13, marginTop: 8, gap: 14 },
  warn: { color: "#925119", fontWeight: "600" },
  arrow: { alignItems: "center", justifyContent: "center", width: 46, height: 46 },
});
