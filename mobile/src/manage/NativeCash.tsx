import { invalidateRecentReads } from "../offline/freshness";
import { useGroupRows, useGroupTab } from "./GroupTab";
import { cashMonth, cashRows, periodDetail, rowStatus } from "./cashMonths";
import { ActionButton } from "../components/ActionButton";
import { StatusBar } from "expo-status-bar";
import { field } from "../components/FieldInput";
import { FineReceipt } from "../member/FineReceipt";
import { FineLinks, LoanFine } from "../member/LoanFine";
import { AdminLoading, CashSummary } from "./AdminSummary";
import { forgetCash } from "../offline/store";
import type { MovementSelection } from "./cashMovements";
import { readText } from "../offline/files";
import { paymentKey } from "./paymentAttempt";
import { OfflineBanner, savedLabel } from "../member/parts";
import { MovementHistory } from "./MovementHistory";
import { MemberHistory } from "./MemberHistory";
import { Segmented } from "../member/finance/kit";
import { homeSummary } from "../member/homeSummary";
import { ManualPayment } from "./ManualPayment";
import { PendingQueue } from "./PendingQueue";
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, Keyboard, Modal, useWindowDimensions, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Session } from "../api";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import DotTexture from "../components/DotTexture";
import { useCopy } from "./useCopy";
import { longDay, money, periodName, plural, shortDay } from "../member/format";
import { BigMoney, Card, Empty, Row, s as ui } from "../member/ui";
import { type ChargeLine, type MemberLoan } from "../member/types";
import { Avatar } from "../member/Avatar";
import { cashMemberRequest, cashRequest, cashSearch, initials, type CashMemberDetail, type CashMemberRow, type CashView } from "./types";

type Props = {
  search: ReturnType<typeof import("./useNativeCash").useNativeCash>["search"];
  onTools: (period?: string) => void;
  session: Session;
  slug: string;
  initialMovements?: boolean;
  returnTo?: MovementSelection;
  remember: (selection?: MovementSelection) => void;
  onSessionEnd: () => void;
};


export default function NativeCash({ initialMovements, search, onTools, returnTo, remember, session, slug, onSessionEnd }: Props) {
  const [reload, reloadQueue] = useState(0);
  const [movements, showMovements] = useState(!!returnTo || !!initialMovements);
  const [payment, pay] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [notice, notify] = useState("");
  const { draft, filter, setFilter } = search;
  // El borrador sobrevive a las herramientas, pero escribir solo actualiza Caja.
  const [query, setQuery] = useState(draft.read);
  const changeQuery = (value: string) => {
    draft.write(value);
    setQuery(value);
  };
  const [focused, setFocused] = useState(false);
  const list = React.useRef<FlatList<CashMemberRow>>(null);
  const [searching, setSearching] = useState(!!query);
  const { width, fontScale } = useWindowDimensions();
  const [open, setOpen] = useState<(Pick<CashMemberRow, "id" | "name"> & { tab?: "history" | "loans" }) | null>(null);
  const showRows = useGroupRows();
  const { number: refreshKey, preparing, pauseOnScroll } = useGroupTab(!movements && !payment && !choosing && !open);
  const { data, savedAt, verified, checking, error, refreshing, refresh, refreshAfterWrite } = useCopy<CashView>(session, cashRequest(slug), refreshKey, onSessionEnd, preparing);
  if (choosing && !verified) setChoosing(false);
  const narrow = (width - 32) / fontScale < 300;
  const month = data && cashMonth(data, search.period);
  const period = month?.period;

  const ordered = useMemo(() => data ? cashRows(data, filter, period, search.nameOrder) : [], [data, filter, period, search.nameOrder]);
  const findMembers = useMemo(() => cashSearch(ordered), [ordered]);
  const rows = useMemo(() => findMembers(query), [findMembers, query]);
  const today = data?.today ?? "";
  const openMember = React.useCallback((row: CashMemberRow) => {
    Keyboard.dismiss();
    setOpen(row);
  }, []);
  const renderMember = React.useCallback(({ item }: { item: CashMemberRow }) => (
    <MemberRow period={period} row={item} today={today} onOpen={openMember} />
  ), [period, today, openMember]);

  if (!data)
    return (
      <View style={st.center}>
        {error ? (
          <>
            <Text style={[ui.text, { textAlign: "center" }]}>{error}</Text>
            <ActionButton label="Reintentar" onPress={refresh} />
          </>
        ) : (
          <AdminLoading />
        )}
      </View>
    );
  if (choosing && verified) return (
    <CashPaymentPicker nameOrder={search.nameOrder} data={data} period={period} initialQuery={query}
      cancel={() => setChoosing(false)}
      select={row => {
        Keyboard.dismiss();
        notify("");
        setChoosing(false);
        pay(row.id);
      }} />
  );
  const t = data.totals;
  // Mientras se valida la copia, reservar la barra evita desplazar la lista dos veces.
  const checkingBalances = checking && !focused && !!t.members && !error;
  const months = data.months ?? [];
  const index = month ? months.indexOf(month) : -1;
  const filters = month ? [
    ["all", "Todos", t.members],
    ["unpaid", "Sin pago", month.assigned - month.complete - month.partial],
    ["partial", "Parciales", month.partial],
    ["complete", "Pagados", month.complete],
  ] as const : [
    ["all", "Todos", t.members],
    ["overdue", "Atrasados", t.overdueMembers],
    ["clear", "Sin deuda", t.clearMembers],
  ] as const;
  const message = notice ? (
    <Tap accessibilityRole="button" onPress={() => notify("")} style={{ padding: 12, backgroundColor: brand.goldWash }}>
      <Text style={ui.text}>{notice} · Cerrar</Text>
    </Tap>
  ) : null;
  const reloadBalances = () => {
    // Un pago familiar o una anulación pueden afectar a varias fichas.
    void forgetCash(session.user.id, slug).catch(() => undefined);
    refreshAfterWrite();
    reloadQueue(v => v + 1);
  };
  const memberSheet = open && (
      <MemberSheet
        key={session.sessionId + ":" + slug + ":" + open.id}
        session={session}
        slug={slug}
        period={period}
        row={open}
        refreshKey={refreshKey + reload}
        onReversed={() => {
          setOpen(null);
          notify("Pago anulado");
          reloadBalances();
        }}
        onClose={() => setOpen(null)}
        onPay={(id) => {
          setOpen(null);
          notify("");
          pay(id);
        }}
        onSessionEnd={onSessionEnd}
      />
  );
  return (
    <>
      {movements && !payment && <MovementHistory revision={reload} initial={returnTo} remember={remember} message={message}
        today={data.today} session={session} slug={slug} onSessionEnd={onSessionEnd}
        onMember={(id, tab) => setOpen({ id, tab, name: data.members.find(m => m.id === id)?.name ?? "Ficha del socio" })}
        onClose={() => { remember(undefined); showMovements(false); notify(""); }}>
        {memberSheet}
      </MovementHistory>}
      {!!payment && (
        <ManualPayment
          session={session}
          key={payment}
          member={payment}
          period={movements ? undefined : period}
          slug={slug}
          onSessionEnd={onSessionEnd}
          onClose={() => pay(null)}
          onSavingsDone={amount => {
            pay(null);
            notify(amount ? "Pago con ahorro registrado · " + money(amount) : "");
            reloadBalances();
          }}
          onDone={() => {
            pay(null);
            notify("Pago registrado");
            reloadBalances();
          }}
        />
      )}
      {!movements && message}
      <View style={st.screen}>
        <FlatList
          style={st.screen}
          ref={list}
          contentContainerStyle={st.list}
          data={showRows ? rows : []}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={4}
          updateCellsBatchingPeriod={100}
          windowSize={5}
          maxToRenderPerBatch={3}
          scrollEventThrottle={100}
          onScroll={pauseOnScroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { invalidateRecentReads(); refresh(); reloadQueue(v => v + 1); }} colors={[brand.forest]} />}
          ItemSeparatorComponent={MemberSeparator}
          ListHeaderComponent={
            <View>
              <OfflineBanner savedAt={savedAt} manual />
              {error ? <Text style={st.error}>{error}</Text> : null}
              {!searching && <View style={st.tools}>
                {!!months.length && (
                  <View style={st.mode} accessibilityRole="tablist">
                    {(["Mes", "Ciclo"] as const).map((label, i) => {
                      const active = !!month === (i === 0);
                      return (
                        <Tap key={label} accessibilityRole="tab" accessibilityState={{ selected: active }}
                          accessibilityLabel={i ? "Todo el ciclo" : "Por mes"} style={st.modeTap}
                          onPress={() => { if (!active) search.setPeriod(i ? "cycle" : cashMonth(data)!.period); }}>
                          <Text style={[st.modeText, active && st.modeActive]}>{label}</Text>
                        </Tap>
                      );
                    })}
                  </View>
                )}
                <View style={{ flex: 1 }} />
                <Tap accessibilityRole="button" accessibilityLabel="Buscar socio" style={st.iconButton} onPress={() => setSearching(true)}>
                  <Ionicons name="search" size={22} color={brand.forest} />
                </Tap>
                <Tap accessibilityRole="button" accessibilityLabel="Movimientos del ciclo" style={st.iconButton} onPress={() => showMovements(true)}>
                  <Ionicons name="time-outline" size={24} color={brand.forest} />
                </Tap>
                <Tap disabled={!verified} accessibilityRole="button" accessibilityLabel="Herramientas de Caja" style={st.iconButton} onPress={() => onTools(period)}>
                  <Ionicons name="grid-outline" size={21} color={verified ? brand.forest : brand.muted} />
                </Tap>
              </View>}
              {searching && (
              <View style={[field.frame, st.search, focused && field.active]}>
                <Ionicons name="search" size={20} color={focused ? brand.forest : brand.muted} />
                <TextInput
                  autoFocus={!query}
                  selectionColor={brand.forest} underlineColorAndroid="transparent"
                  onFocus={() => {
                    setFocused(true);
                    setSearching(true);
                    list.current?.scrollToOffset({ offset: 0, animated: false });
                  }}
                  onBlur={() => setFocused(false)}
                  value={query}
                  onChangeText={changeQuery}
                  placeholder="Buscar socio"
                  placeholderTextColor={brand.muted}
                  style={st.searchInput}
                  returnKeyType="search"
                  autoCorrect={false}
                  accessibilityLabel="Buscar socio"
                />
                {searching ? (
                  <Tap accessibilityRole="button" accessibilityLabel="Cerrar búsqueda" onPress={() => {
                    Keyboard.dismiss();
                    changeQuery("");
                    setSearching(false);
                  }} style={st.closeSearch}>
                    <Ionicons name="close-circle" size={20} color={brand.muted} />
                  </Tap>
                ) : null}
              </View>
              )}
              {month ? (
                <View style={[st.month, searching && st.searchMonth]}>
                  <View style={st.calendar}>
                    <Tap accessibilityRole="button" accessibilityLabel="Mes anterior" disabled={!index}
                      style={st.iconButton} onPress={() => search.setPeriod(months[index - 1].period)}>
                      <Ionicons name="chevron-back" size={22} color={index ? "white" : "#ffffff50"} />
                    </Tap>
                    <Text accessibilityLiveRegion="polite" style={st.monthTitle}>{periodName(month.period)}</Text>
                    <Tap accessibilityRole="button" accessibilityLabel="Mes siguiente" disabled={!months[index + 1]}
                      style={st.iconButton} onPress={() => search.setPeriod(months[index + 1].period)}>
                      <Ionicons name="chevron-forward" size={22} color={months[index + 1] ? "white" : "#ffffff50"} />
                    </Tap>
                  </View>
                  {!searching && <View style={st.monthNumbers}>
                    <View style={[st.balance, narrow && { flexDirection: "column" }]}>
                      <Stat label="Pagado" value={money(month.applied)} />
                      <Stat label="Pendiente" value={money(month.pending)} right={!narrow} />
                    </View>
                    <PaymentMeter paid={month.applied} pending={month.pending} />
                  </View>}
                </View>
              ) : !searching && <CashSummary totals={t} verified={verified} />}
              <View style={{ display: searching ? "none" : "flex" }}>
                <PendingQueue enabled={verified && !preparing} version={refreshKey + ":" + reload} onRefresh={reloadBalances} key={`${session.sessionId}:${slug}`} session={session} slug={slug} onSessionEnd={onSessionEnd} />
              </View>
              <View style={st.filters} accessibilityRole="tablist">
                {filters.map(([key, label, count]) => {
                  const active = filter === key;
                  return (
                    <Tap key={key} accessibilityRole="tab" accessibilityLabel={`${label}, ${count}`}
                      accessibilityState={{ selected: active }} onPress={() => setFilter(key)}
                      style={[st.filter, narrow && { flexBasis: "50%" }, active && st.selectedFilter]}>
                      <Text style={[st.count, active && st.selectedText]}>{count}</Text>
                      <Text style={[st.filterText, active && st.selectedText]}>{label}</Text>
                    </Tap>
                  );
                })}
              </View>
              {searching && <Text style={ui.small} accessibilityLiveRegion="polite">
                {plural(rows.length, "resultado", "resultados")}
              </Text>}
            </View>
          }
          ListEmptyComponent={
            query.trim() ? (
              <Empty title="Sin coincidencias" text={filter === "all" ? "Prueba con otro apellido o nombre." : "Prueba con Todos o cambia la búsqueda."} />
            ) : month && t.members ? (
              <Empty title={filter === "unpaid" ? "Nadie con cargos sin abonar" : filter === "partial" ? "Sin pagos parciales este mes" : "Aún no hay pagos completos"}
                text="En Todos puedes ver el estado de cada socio." />
            ) : (
              <Empty
                title={!t.members ? "Grupo sin socios" : filter === "overdue" ? "Sin atrasos" : "Todos tienen saldo pendiente"}
                text={!t.members ? "Los socios aparecerán aquí cuando se incorporen al grupo." : filter === "overdue" ? "No hay cuotas vencidas." : "En Todos puedes consultar cada importe y su vencimiento."}
              />
            )
          }
          renderItem={renderMember}
        />
        {(verified || checkingBalances) && !!t.members && !focused && (
          <View style={st.payBar}>
            <Tap accessibilityRole="button" disabled={!verified}
              accessibilityState={{ disabled: !verified, busy: checkingBalances }}
              style={[st.startPayment, !verified && { backgroundColor: brand.muted }]}
              onPress={() => { if (verified) setChoosing(true); }}>
              <Text style={st.payTitle}>{verified ? "Registrar pago" : "Verificando saldos…"}</Text>
            </Tap>
          </View>
        )}
      </View>
      {!movements && memberSheet}
    </>
  );
}

function CashPaymentPicker({ nameOrder, data, period, initialQuery, cancel, select }: {
  nameOrder: Props["search"]["nameOrder"];
  data: CashView;
  period?: string;
  initialQuery: string;
  cancel: () => void;
  select: (row: CashMemberRow) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const roster = useMemo(() => cashRows(data, "all", period, nameOrder)
    .sort((a, b) => Number(b.state === "overdue") - Number(a.state === "overdue")), [data, period, nameOrder]);
  const findMembers = useMemo(() => cashSearch(roster), [roster]);
  const rows = useMemo(() => findMembers(query), [findMembers, query]);
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { cancel(); return true; });
    return () => listener.remove();
  }, [cancel]);
  return (
    <View style={[st.screen, { paddingHorizontal: 16 }]}>
      <View style={st.tools}>
        <Tap accessibilityRole="button" accessibilityLabel="Volver a la caja" style={st.iconButton} onPress={cancel}>
          <Ionicons name="arrow-back" size={22} color={brand.forest} />
        </Tap>
        <View style={{ flex: 1, paddingVertical: 10 }}>
          <Text accessibilityRole="header" style={ui.title}>¿Quién paga?</Text>
          <Text style={ui.small}>Registrar pago · Saldos vencidos primero</Text>
        </View>
      </View>
      <View style={[field.frame, st.search, focused && field.active]}>
        <Ionicons name="search" size={20} color={focused ? brand.forest : brand.muted} />
        <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Buscar socio"
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          selectionColor={brand.forest} underlineColorAndroid="transparent"
          placeholder="Buscar socio" placeholderTextColor={brand.muted} style={st.searchInput}
          returnKeyType="search" autoCorrect={false} />
        {!!query && <Tap accessibilityRole="button" accessibilityLabel="Limpiar búsqueda"
          onPress={() => setQuery("")} style={st.closeSearch}>
          <Ionicons name="close-circle" size={20} color={brand.muted} />
        </Tap>}
      </View>
      <FlatList data={rows} keyExtractor={row => row.id} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" initialNumToRender={8} windowSize={5} maxToRenderPerBatch={5}
        ItemSeparatorComponent={MemberSeparator}
        ListEmptyComponent={<Empty title="Sin coincidencias" text="Prueba con otro nombre o apellido." />}
        renderItem={({ item }) => <MemberRow period={item.state === "overdue" ? undefined : period} row={item} today={data.today} onOpen={select} />} />
    </View>
  );
}

function PaymentMeter({ paid, pending }: { paid: number; pending: number }) {
  const fraction = paid + pending > 0 ? paid / (paid + pending) : 0;
  return (
    <View style={st.track} accessible accessibilityLabel="Proporción pagada" accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}>
      <View style={[st.fill, { width: `${fraction * 100}%` }]} />
    </View>
  );
}

function Stat({ label, value, right }: { label: string; value: string; right?: boolean }) {
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, gap: 2, alignItems: right ? "flex-end" : "flex-start" }}>
      <Text style={st.statLabel}>{label}</Text>
      <Text style={st.statValue}>{value}</Text>
    </View>
  );
}

const STATE = {
  overdue: { color: "#C2412D", wash: "#FBE9E5" },
  due: { color: brand.gold, wash: brand.goldWash },
  clear: { color: "#2E7D4F", wash: "#E6F2EA" },
} as const;

function MemberSeparator() {
  return <View style={st.separator} />;
}

const MemberRow = React.memo(function MemberRow({ row, today, onOpen, period }: {
  period?: string;
  row: CashMemberRow;
  today: string;
  onOpen: (row: CashMemberRow) => void;
}) {
  const entry = period ? row.periods?.[period] : undefined;
  const state = period ? (entry?.overdue ? "overdue" : entry?.pending ? "due" : "clear") : row.state;
  const tone = STATE[state];
  const detail = period ? periodDetail(entry) :
    row.state === "overdue"
      ? `Atrasado desde el ${shortDay(row.overdueSince ?? today)} · ${plural(row.overdueCount, "valor", "valores")}`
      : row.next
        ? `Próximo pago el ${shortDay(row.next.dueDay)}`
        : "Sin saldo pendiente";
  const amount = entry ? entry.pending || entry.applied : row.state === "overdue" ? row.overdueTotal : row.next?.total ?? 0;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={[row.name, detail, entry ? (entry.pending ? "Falta " : "Pagado ") + money(amount) : !period && state !== "clear" && money(amount),
      row.status === "suspended" && "Suspendido", row.status === "settled" && "Liquidado",
      row.isSoma && "SOMA"].filter(Boolean).join(". ")} onPress={() => onOpen(row)} style={st.row}>
      <Avatar avatar={row.avatar} initials={row.isSoma ? "S" : initials(row.name)} size={38} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={st.name} numberOfLines={2}>{row.name}</Text>
        <Text style={[st.detail, state === "overdue" && { color: tone.color, fontWeight: "700" }]}>{period ? rowStatus(entry) : detail}</Text>
        {!period && row.overdueFines > 0 && <Text style={ui.fine}>Incluye {money(row.overdueFines)} de multa</Text>}
        {!!entry?.finePending && <Text style={ui.fine}>Multa pendiente · {money(entry.finePending)}</Text>}
        {!!entry?.finePaid && <Text style={ui.small}>Multa pagada · {money(entry.finePaid)}</Text>}
        {row.status !== "active" || row.isSoma ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {row.status === "suspended" ? <Badge text="Suspendido" /> : row.status === "settled" ? <Badge text="Liquidado" /> : null}
            {row.isSoma ? <Badge text="SOMA" /> : null}
          </View>
        ) : null}
      </View>
      {period ? entry ? (
        <View style={{ maxWidth: "38%", alignItems: "flex-end" }}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[st.amount, { maxWidth: "100%", color: state === "due" ? brand.ink : tone.color }]}>{money(amount)}</Text>
          <Text style={st.detail}>{entry.pending ? "Falta" : "Pagado"}</Text>
        </View>
      ) : null : row.state === "clear" ? (
        <Ionicons name="checkmark-circle" size={24} color={tone.color} accessibilityLabel="al día" />
      ) : (
        <Text numberOfLines={1} adjustsFontSizeToFit style={[st.amount, state === "overdue" && { color: tone.color }]}>{money(amount)}</Text>
      )}
      <Ionicons name="chevron-forward" size={15} color="#829086" />
    </Tap>
  );
});

function Badge({ text }: { text: string }) {
  return (
    <View style={st.badge}>
      <Text style={st.badgeText}>{text}</Text>
    </View>
  );
}

export function MemberSheet({
  backLabel = "Volver a la caja",
  period,
  session,
  slug,
  row,
  onReversed,
  refreshKey,
  onClose,
  onPay,
  onSessionEnd,
}: {
  session: Session;
  slug: string;
  period?: string;
  backLabel?: string;
  row: (Pick<CashMemberRow, "id" | "name"> & { tab?: "history" | "loans" }) | null;
  onReversed: () => void;
  refreshKey: number;
  onClose: () => void;
  onPay: (id: string) => void;
  onSessionEnd: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [tab, choose] = useState<"due" | "history" | "loans">(row?.tab ?? "due");
  const [version, reload] = useState(0);
  const [showCycle, setShowCycle] = useState(false);
  const { data, savedAt, verified, checking, error, refreshing, refresh } = useCopy<CashMemberDetail>(session, row ? cashMemberRequest(slug, row.id) : null, refreshKey, onSessionEnd);
  const view = data && data.member.id === row?.id ? data.view : null;
  const attemptKey = view && row ? paymentKey(view.group.id, row.id) : null;
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  useEffect(() => {
    if (!attemptKey || !verified) return;
    let active = true;
    void readText(session.user.id, attemptKey).then(raw => {
      if (active) setPendingKey(raw === null ? null : attemptKey);
    });
    return () => { active = false; };
  }, [attemptKey, verified, session.user.id]);
  const unresolved = !!attemptKey && pendingKey === attemptKey;
  const summary = view && homeSummary(view);
  const entry = period && data?.periods?.[period];
  const monthly = !!(entry && period);
  const pendingLines = monthly ? view?.due.groups.flatMap(g => g.lines.filter(line => line.period === period)) ?? [] : [];
  const paidLines = view?.paid.flatMap(group => group.lines.filter(line => line.period === period)) ?? [];
  const update = () => {
    refresh();
    if (tab === "history") reload(n => n + 1);
  };
  return (
    <Modal visible={!!row} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={st.sheet}>
        {row && <StatusBar style="dark" />}
        <View style={[st.sheetTop, { paddingTop: 6 + insets.top }]}>
          <Tap accessibilityRole="button" accessibilityLabel={backLabel} onPress={onClose} style={st.iconButton} hitSlop={6}>
            <Ionicons name="arrow-back" size={24} color={brand.forest} />
          </Tap>
          <View style={{ flex: 1 }}>
            <Text style={[st.sheetTitle, { flex: 0 }]}>{data?.member.name ?? row?.name}</Text>
            {view && <Text style={ui.small}>{view.group.name} · {view.group.cycleYear}</Text>}
          </View>
          {data?.member.status === "suspended" && <Badge text="Suspendido" />}
          {data?.member.status === "settled" && <Badge text="Liquidado" />}
        </View>
        {!view || !summary || !row ? (
          <View style={st.center}>{error ? (
            <Tap accessibilityRole="button" onPress={refresh}>
              <Text style={ui.text}>{error}</Text><Text style={ui.label}>Reintentar</Text>
            </Tap>
          ) : <ActivityIndicator color={brand.forest} size="large" />}</View>
        ) : (
          <>
            <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
              <Segmented value={tab} onChange={choose} options={[
                { value: "due", label: "Resumen" },
                { value: "history", label: "Historial" },
                { value: "loans", label: "Préstamos" },
              ]} />
            </View>
            <ScrollView key={tab} contentContainerStyle={[st.content, { paddingBottom: 24 + insets.bottom }]}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={update} colors={[brand.forest]} />}>
              {tab === "history" ? (
                <MemberHistory onReversed={onReversed} version={refreshKey + ":" + version} allowed={verified} session={session} today={view.today}
                  path={cashMemberRequest(slug, row.id).path + "/history"} onSessionEnd={onSessionEnd} />
              ) : tab === "loans" ? (
                view.loans.length ? view.loans.map(loan => (
                  <LoanAccount key={loan.id} loan={loan} today={view.today} />
                )) : <Empty pose="coffee" title="Sin préstamos registrados" text="Cuando este socio tenga un préstamo en el grupo, aquí verás sus cuotas y vencimientos." />
              ) : <>
                {entry && period ? (
                  <View style={st.hero}>
                    <Text style={st.heroEyebrow}>{periodName(period).toUpperCase()}</Text>
                    <View style={st.balance}>
                      <Stat label="Pagado" value={money(entry.applied)} />
                      <Stat label="Falta" value={money(entry.pending)} right />
                    </View>
                    <PaymentMeter paid={entry.applied} pending={entry.pending} />
                    {entry.lastDay && <Text style={st.heroText}>Último pago · {longDay(entry.lastDay, period + "-01")}</Text>}
                  </View>
                ) : <View style={st.hero}>
                  <DotTexture />
                  <Text style={st.heroEyebrow}>{summary.label.toUpperCase()}</Text>
                  {summary.amount !== null && <BigMoney value={summary.amount} light />}
                  {summary.overdue && <Text style={st.heroText}>
                    Desde el {longDay(view.due.overdueSince ?? view.today, view.today)}
                    {view.due.finePerDay > 0 ? " · La multa sube " + money(view.due.finePerDay) + " por día" : ""}
                  </Text>}
                  <View style={st.heroStats}>
                    <Stat label="Ahorrado" value={money(view.savings.saved)} />
                    <Stat label="Pendiente del ciclo" value={money(view.due.total)} />
                  </View>
                </View>}
                {!!pendingLines.length && <Card>
                  <Text style={ui.label}>Por pagar</Text>
                  {pendingLines.map(line => <Line today={view.today} key={line.id} line={line} monthly />)}
                </Card>}
                {!!paidLines.length && period && (
                  <Card>
                    <Text style={ui.label}>Ya pagado</Text>
                    {paidLines.map(line => (
                      <React.Fragment key={line.id}>
                        {line.amount > 0 && line.concept !== "fine" && <Row>
                          <Text style={[ui.text, { flex: 1 }]}>{line.label}</Text>
                          <Text style={ui.amount}>{money(line.amount)}</Text>
                        </Row>}
                        {line.concept === "fine" ? <FineReceipt fine={line.amount} /> :
                          line.fine > 0 && <FineReceipt fine={line.fine} base={line.amount} />}
                      </React.Fragment>
                    ))}
                  </Card>
                )}
                {monthly && <Tap accessibilityRole="button" accessibilityState={{ expanded: showCycle }}
                  style={[ui.row, { minHeight: 48 }]} onPress={() => setShowCycle(v => !v)}>
                  <Ionicons name="calendar-outline" size={20} color={brand.forest} />
                  <View style={{ flex: 1 }}>
                    <Text style={ui.label}>Todo el ciclo</Text>
                    {!!view.due.overdueTotal && <Text style={ui.fine}>{money(view.due.overdueTotal)} vencidos</Text>}
                  </View>
                  <Ionicons name={showCycle ? "chevron-up" : "chevron-down"} size={20} color={brand.forest} />
                </Tap>}
                {monthly && showCycle && <Card>
                  <Row><Text style={[ui.label, { flex: 1 }]}>Ahorrado</Text><Text style={ui.amount}>{money(view.savings.saved)}</Text></Row>
                  <Row><Text style={[ui.label, { flex: 1 }]}>Pendiente</Text><Text style={ui.amount}>{money(view.due.total)}</Text></Row>
                </Card>}
                {(!monthly || showCycle) && (view.due.groups.length === 0 ? (
                  <Empty pose="success" title="Sin saldo pendiente" text="Este socio está al día con sus pagos en el grupo." />
                ) : (
                  view.due.groups.map((group) => (
                    <Card key={group.key}>
                      <Row style={{ justifyContent: "space-between" }}>
                        <Text style={[ui.title, { fontSize: 18, flex: 1 }, group.overdue && { color: "#C2412D" }]}>
                          {group.overdue ? "Atrasado" : `Vence el ${longDay(group.dueDay ?? view.today, view.today)}`}
                        </Text>
                        <Text style={[ui.amount, group.overdue && { color: "#C2412D" }]}>{money(group.total)}</Text>
                      </Row>
                      {group.lines.map((line) => (
                        <Line today={view.today} key={line.id} line={line} />
                      ))}
                    </Card>
                  ))
                ))}
              </>}
            </ScrollView>
          </>
        )}
        {row && view && !checking && !verified && (savedAt !== null || error) ? (
          <View style={[st.footer, { paddingBottom: 12 + insets.bottom }]}>
            <Tap style={st.retryBalance} accessibilityRole="button" onPress={update}>
              <Ionicons name="cloud-offline-outline" size={21} color="#805314" />
              <View style={{ flex: 1 }}>
                <Text style={ui.label} accessibilityLiveRegion="polite">Saldo sin verificar</Text>
                <Text style={ui.small}>{savedAt !== null ? "Copia del " + savedLabel(savedAt) : error}</Text>
              </View>
              <Text style={[ui.label, { color: brand.forest }]}>Reintentar</Text>
            </Tap>
          </View>
        ) : row && view && (verified || checking) && (unresolved || view.due.total > 0 || data?.hasFamily) ? (
          <View style={[st.footer, { paddingBottom: 12 + insets.bottom }]}>
            <ActionButton disabled={!verified} icon="cash-outline" onPress={() => { if (verified) onPay(row.id); }}
              label={checking ? "Verificando saldo…" : unresolved ? "Comprobar registro" : entry && entry.pending > 0 ? "Registrar abono o pago" : view.due.total > 0 ? "Registrar pago" : "Registrar pago familiar"} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function LoanAccount({ loan, today }: { loan: MemberLoan; today: string }) {
  const [expanded, toggle] = useState(false);
  return (
    <Card>
      <Text style={ui.eyebrow}>{loan.remaining > 0 ? "Préstamo activo" : "Préstamo pagado"}</Text>
      <BigMoney value={loan.original} size={32} />
      <Text style={ui.label}>{loanLeftText(loan.capitalLeft, loan.interestLeft)}</Text>
      <Text style={ui.small}>Pagado · {money(loan.capitalPaid)} de capital y {money(loan.interestPaid)} de interés</Text>
      <LoanFine rows={loan.installments} today={today} />
      {loan.installments.length > 0 && (
        <Tap accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => toggle(!expanded)}
          style={[ui.row, { minHeight: 44 }]}>
          <Text style={[ui.label, { flex: 1 }]}>{expanded ? "Ocultar cuotas" : "Ver cuotas"}
            {loan.overdueInstallments > 0 ? " · " + plural(loan.overdueInstallments, "atrasada", "atrasadas") : ""}
          </Text>
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} color={brand.forest} size={18} />
        </Tap>
      )}
      {expanded && loan.installments.map((item, i) => (
        <View key={item.period + i} style={{ gap: 4, paddingVertical: 8, borderTopWidth: 1, borderColor: brand.line }}>
          <Row>
            <Text style={[ui.label, { flex: 1 }]}>{longDay(item.dueDay, today)}</Text>
            <Text style={ui.label}>{item.status === "paid" ? "Pagada" : "Falta " + money(item.pending)}</Text>
          </Row>
          <Text style={ui.small}>Capital {money(item.capital)} · Interés {money(item.interest)}</Text>
          {item.status === "overdue" && (item.fine ?? 0) > 0 && <Text style={ui.fine}>Multa incluida · {money(item.fine ?? 0)}</Text>}
        </View>
      ))}
    </Card>
  );
}

export function loanLeftText(capital: number, interest: number) {
  const parts = [capital > 0 ? `${money(capital)} de capital` : "", interest > 0 ? `${money(interest)} de interés` : ""].filter(Boolean);
  return parts.length ? `Le falta ${parts.join(" y ")}` : "Préstamo pagado";
}

function Line({ line, monthly, today }: { today: string; line: ChargeLine; monthly?: boolean }) {
  return (
    <>
    <View style={st.line}>
      <View style={[st.tag, { backgroundColor: line.color }]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label}>{line.label}</Text>
        <Text style={ui.small}>
          {monthly ? (line.status === "overdue" ? "Vencido · " : "Vence · ") + shortDay(line.dueDay) : periodName(line.period)}
          {line.partial ? " · Parcial" : ""}
        </Text>

      </View>
      <Text style={ui.amount}>{money(line.amount)}</Text>
    </View>
    {(line.fine > 0 || line.concept === "fine") && <FineLinks lines={[line]} today={today} compact />}
    </>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.paper },
  list: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 },
  closeSearch: { minHeight: 48, minWidth: 44, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24, backgroundColor: brand.paper },
  error: { color: "#B42318", fontSize: 14, fontWeight: "600" },
  hero: { backgroundColor: brand.forest, borderRadius: 26, padding: 20, overflow: "hidden", gap: 6 },
  heroEyebrow: { color: brand.gold, fontSize: 12, fontWeight: "800", letterSpacing: 1.6 },
  heroText: { color: "rgba(255,255,255,0.88)", fontSize: 15, lineHeight: 21 },
  heroStats: { flexDirection: "row", gap: 12, marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)" },
  statLabel: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "700" },
  statValue: { color: "#FFFFFF", fontFamily: display, fontSize: 18 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 48, fontSize: 16, color: brand.ink, paddingHorizontal: 0, paddingVertical: 10 },
  payBar: { flexDirection: "row", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 7, backgroundColor: brand.surface, borderTopWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
  startPayment: { flex: 1, maxWidth: 560, minHeight: 48, backgroundColor: brand.forest, borderRadius: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 8, gap: 6 },
  payTitle: { fontFamily: display, fontSize: 16, color: "white", flexShrink: 1, textAlign: "center" },
  tools: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginBottom: 5 },
  mode: { flexDirection: "row", alignItems: "center" },
  modeTap: { minHeight: 48, justifyContent: "center" },
  modeText: { color: brand.muted, fontSize: 15, fontWeight: "700", paddingHorizontal: 13, paddingVertical: 7 },
  modeActive: { color: brand.forestDeep, backgroundColor: "#DCE9DD", borderRadius: 18, overflow: "hidden" },
  month: { backgroundColor: brand.forest, borderRadius: 20, paddingHorizontal: 4 },
  searchMonth: { marginTop: 6, borderRadius: 14 },
  calendar: { flexDirection: "row", alignItems: "center" },
  monthTitle: { flex: 1, color: "white", textAlign: "center", textTransform: "capitalize", fontSize: 17, fontFamily: display },
  monthNumbers: { gap: 12, paddingHorizontal: 14, paddingBottom: 16 },
  balance: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  track: { height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: "#ffffff38" },
  fill: { height: 5, backgroundColor: brand.goldSoft },
  filters: { flexDirection: "row", flexWrap: "wrap", borderBottomColor: brand.line, borderBottomWidth: 1, marginTop: 5 },
  filter: { flex: 1, minHeight: 62, gap: 2, paddingVertical: 6, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  selectedFilter: { borderBottomColor: brand.forest },
  count: { fontFamily: display, color: brand.muted, fontSize: 19 },
  filterText: { textAlign: "center", fontSize: 13, fontWeight: "600", color: brand.muted },
  selectedText: { color: brand.forestDeep, fontWeight: "800" },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: brand.line, marginLeft: 48 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, minHeight: 68 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: display, fontSize: 16 },
  name: { fontSize: 15, fontWeight: "700", color: brand.ink },
  detail: { fontSize: 13, lineHeight: 18, color: brand.muted },
  amount: { maxWidth: "38%", fontFamily: display, fontSize: 18, color: brand.ink },
  badge: { backgroundColor: "#EFEDE5", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: "700", color: brand.muted },
  sheet: { flex: 1, backgroundColor: brand.paper },
  sheetTop: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFFFFF", paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderColor: brand.line },
  sheetTitle: { flex: 1, fontFamily: display, fontSize: 19, color: brand.ink },
  iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  line: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  tag: { width: 6, alignSelf: "stretch", borderRadius: 3 },
  retryBalance: {
    flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: "#FAF1D9",
  },
  footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderColor: brand.line },
});
