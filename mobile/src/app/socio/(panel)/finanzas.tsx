import { ModuleBell } from "../../../member/ModuleBell";
import { financeAlerts } from "../../../member/moduleAlerts";
import { useTabPreferences } from "../../../components/TabPreferences";
import { ordered } from "../../../tabOrder";
import { useMovementDraft } from "../../../updateAccess";
import { SomaMascot, feedback } from "../../../components/SomaMascot";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "../../../api";
import Tap from "../../../components/Tap";
import { brand, display } from "../../../brand";
import { useSession } from "../../../sessionContext";
import { FinanceNav, financeTabs } from "../../../member/finance/FinanceNav";
import MemberFinanceView, { ALL_MOVES, type MoveFilter, type FinanceTab } from "../../../member/MemberFinance";
import { FinanceDialog, type Dialog } from "../../../member/finance/forms";
import { requestId, shiftPeriod, todayEcuador } from "../../../member/finance/input";
import type { MyFinance } from "../../../member/finance/types";
import { loadPersonalMonth, personalRequest } from "../../../member/personalRequest";
import { sessionEndMessage } from "../../../member/useMemberGroup";
import { ErrorBanner, OfflineBanner } from "../../../member/parts";
import { enqueueMovement, isConnectionError, loadQueue, peekCopy, removeQueued, watchQueue } from "../../../offline/store";
import type { QueuedMovement } from "../../../offline/queue";
import { Empty, Screen } from "../../../member/ui";


// «Mis finanzas» (gestión personal del socio): ver y gestionar, como la web.
export default function MemberFinance() {
  const insets = useSafeAreaInsets();
  const { session, signOut, syncVersion, syncNow } = useSession();
  const today = todayEcuador();
  const [month, setMonth] = useState(today.slice(0, 7));
  // Lo último que se vio de este mes aparece al instante.
  const [data, setData] = useState<MyFinance | null>(() => peekCopy<MyFinance>(session?.user.id, personalRequest(today.slice(0, 7)).key)?.data ?? null);
  const { orders } = useTabPreferences();
  const [verified, verify] = useState<MyFinance>();
  const alerts = React.useMemo(() => data ? financeAlerts(data, today) : [], [data, today]);
  const [agendaKind, filterAgenda] = useState<"income" | "expense">();
  const [tab, setTab] = useState<FinanceTab>("summary");
  const [more, setMore] = useState(false);
  const first = ordered(financeTabs.map(item => item.id), orders.finance)[0];
  const scroll = useRef<ScrollView>(null);
  const [account, setAccount] = useState<"bank" | "cash">("bank");
  const [moves, setMoves] = useState<MoveFilter>(ALL_MOVES);
  const selectTab = useCallback((next: FinanceTab, filter = ALL_MOVES) => {
    filterAgenda(undefined);
    setMoves(filter);
    scroll.current?.scrollTo({ y: 0, animated: false });
    setTab(next);
  }, []);
  useFocusEffect(useCallback(() => {
    if (tab === "summary") return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      selectTab("summary");
      return true;
    });
    return () => listener.remove();
  }, [tab, selectTab]));
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { action } = useLocalSearchParams<{action?:string}>();
  const landing = useRef(first);
  useEffect(() => { landing.current = first; }, [first]);
  useFocusEffect(useCallback(() => {
    const initial = landing.current;
    setMore(initial === "more");
    selectTab(initial === "more" ? "summary" : initial);
  }, [selectTab]));
  useFocusEffect(useCallback(() => {
    if (!action) return;
    setMore(false);
    router.setParams({ action: undefined });
    const kind=action==="alert-income"?"income":action==="alert-expense"?"expense":undefined;
    selectTab(action==="alert-loans"?"loans":action === "agenda" || kind ? "agenda" : "summary");
    if(kind)filterAgenda(kind);
    if (action === "expense" || action === "income") setDialog({ type: "movement", kind: action, account });
  }, [action, account, selectTab]));
  useMovementDraft(dialog?.type === "movement");
  const [celebrate, setCelebrate] = useState<"success" | "saving" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | { unavailable: true }>("");
  const [refreshing, setRefreshing] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [pending, setPending] = useState<QueuedMovement[]>([]);
  useEffect(() => watchQueue((id, items) => {
    if (session?.user.id === id) setPending(items);
  }), [session]);
  const waiting = pending.filter(item => !item.error).length;
  const queued = useRef(false);
  const savedMovement = useRef<QueuedMovement["body"] | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const previousSync = useRef(syncVersion);
  useFocusEffect(useCallback(() => {
    if (previousSync.current === syncVersion) return;
    previousSync.current = syncVersion;
    setNotice("Se sincronizaron movimientos guardados en este celular.");
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 3500);
  }, [syncVersion]));

  const generation = useRef(0);
  const selectMonth = (next: string) => {
    generation.current++;
    const copy = peekCopy<MyFinance>(session?.user.id, personalRequest(next).key);
    setData(copy?.data ?? null);
    setSavedAt(session?.offline ? copy?.savedAt ?? null : null);
    setError("");
    setMonth(next);
  };

  const load = useCallback(
    async (manual = false, depositId?: string) => {
      if (!session) return;
      const id = ++generation.current;
      const active = () => generation.current === id;
      setRefreshing(manual);
      try {
        if (manual) await syncNow();
        if (!active()) return;
        const result = await loadPersonalMonth(session, month, manual, active, (value, timestamp) => {
          setData(value);
          setSavedAt(timestamp);
        });
        if (active()) verify(result.savedAt === null ? result.data : undefined);
        if (active() && depositId && result.savedAt === null) {
          const goal = result.data.goals?.goals.find(g => g.id === depositId);
          if (goal?.plan.achieved) {
            setCelebrate("success");
            setNotice("¡Meta cumplida! " + goal.name);
            if (noticeTimer.current) clearTimeout(noticeTimer.current);
            noticeTimer.current = setTimeout(() => setNotice(""), 3500);
            feedback("goal");
          } else feedback("saving");
        }
        if (active()) setError("");
      } catch (err) {
        if (!active()) return;
        const ended = sessionEndMessage(err);
        if (ended) void signOut(ended);
        else if (err instanceof ApiError && [403, 404].includes(err.status)) {
          setData(null);
          setError({ unavailable: true });
        } else setError(err instanceof Error ? err.message : "No se pudo cargar.");
      } finally {
        if (active()) {
          setRefreshing(false);
          const items = await loadQueue(session.user.id);
          if (active()) setPending(items);
        }
      }
    },
    // syncVersion: al mandarse lo anotado sin internet, se vuelve a pedir el mes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, signOut, month, syncVersion, syncNow],
  );
  useFocusEffect(useCallback(() => {
    void load();
    return () => { generation.current++; };
  }, [load]));
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  useFocusEffect(useCallback(() => {
    if (dialog || session?.offline) return;
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") void load();
    });
    return () => sub.remove();
  }, [dialog, load, session?.offline]));
  const send = useCallback(
    async (path: string, body: object, method?: "POST" | "PUT") => {
      if (!session) throw new Error("Vuelve a ingresar.");
      // Un gasto o ingreso nuevo lleva su requestId desde el primer intento: si la conexión se cae
      // a mitad de camino, la cola lo reenvía con la misma clave y el servidor no lo duplica.
      const movement = path === "transactions" && !method ? { ...(body as QueuedMovement["body"]), requestId: requestId() } : null;
      savedMovement.current = movement;
      if (movement && session.offline) {
        await enqueueMovement(session.user.id, movement);
        queued.current = true;
        return null;
      }
      try {
        return await api(`personal/${path}`, session, movement ?? body, method);
      } catch (err) {
        if (movement && isConnectionError(err)) {
          await enqueueMovement(session.user.id, movement);
          queued.current = true;
          return null;
        }
        const ended = sessionEndMessage(err);
        if (ended) void signOut(ended);
        throw err;
      }
    },
    [session, signOut],
  );

  const get = useCallback(
    async (path: string) => {
      try {
        return await api(`personal/${path}`, session);
      } catch (err) {
        const ended = sessionEndMessage(err);
        if (ended) void signOut(ended);
        throw err;
      }
    },
    [session, signOut],
  );

  const done = (message: string) => {
    setDialog(null);
    const wasQueued = queued.current;
    queued.current = false;
    const deposit = !wasQueued && dialog?.type === "goalMove" && dialog.kind === "deposit";
    setCelebrate(deposit ? "saving" : null);
    setNotice(wasQueued ? "Sin internet: quedó guardado en el celular y se enviará solo al volver la conexión." : message);
    const saved = savedMovement.current;
    savedMovement.current = null;
    if (saved) {
      setAccount(saved.account ?? "bank");
      selectTab("movements");
    }
    if (wasQueued) {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      noticeTimer.current = setTimeout(() => setNotice(""), 5000);
      return;
    }
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 3500);
    // Una corrección conserva el mes. Un registro manual abre la fecha elegida.
    const current = saved?.occurredOn.slice(0, 7) ?? (dialog?.type === "void" ? month : today.slice(0, 7));
    if (month !== current) selectMonth(current);
    else void load(true, deposit ? dialog.goal.id : undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: brand.paper }}>
      <StatusBar style="light" />
      <View style={[st.top, { paddingTop: insets.top + 6 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Tap accessibilityRole="button" accessibilityLabel="Volver a SOMA" onPress={()=>router.navigate("/socio")} style={{width:44,minHeight:48,justifyContent:"center",alignItems:"center"}}><Ionicons name="arrow-back" color="white" size={23}/></Tap>
          <Text accessibilityRole="header" style={[st.heading,{flex:1}]}>{tab === "loans" ? "Me deben" : tab === "interest" ? "Interés" : tab === "somaFund" ? "Fondos de SOMA" : "Mis finanzas"}</Text>
          {session && data && <ModuleBell key={session.user.id} user={session.user.id} scope="personal" module="finance"
            rows={alerts} synced={data === verified && !savedAt && !session.offline && !error}
            visit={(page, category) => {
              setMore(false);
              selectTab(page === "loans" ? "loans" : "agenda");
              if (category === "income" || category === "expense") filterAgenda(category);
            }} />}
          {data && tab === "movements" ? (
            <Tap accessibilityRole="button" accessibilityLabel="Registrar movimiento" onPress={() => setDialog({ type: "movement", kind: "expense", account })}
              style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 48, paddingHorizontal: 8 }}>
              <Ionicons name="add-circle-outline" color={brand.goldSoft} size={21} />
              <Text style={{ color: brand.goldSoft, fontWeight: "700" }}>Registrar</Text>
            </Tap>
          ) : null}
        </View>
      </View>
      <Screen scrollRef={scroll} refreshing={refreshing} onRefresh={() => void load(true)}>
        {typeof error === "string" ? <ErrorBanner text={error} /> : (
          <Empty pose="notebook" title="Finanzas personales sin activar" text="Esta función aún no está habilitada para tu cuenta. Si ya tienes acceso, desliza hacia abajo para actualizar." />
        )}
        <OfflineBanner savedAt={savedAt} />
        {waiting > 0 && <Text accessibilityLiveRegion="polite" style={st.waiting}>
          {waiting === 1 ? "1 movimiento pendiente de sincronización" : waiting + " movimientos pendientes de sincronización"}
        </Text>}
        {!data && error && month !== today.slice(0, 7) ? (
          <Tap accessibilityRole="button" style={st.returnMonth} onPress={() => selectMonth(today.slice(0, 7))}>
            <Ionicons name="calendar-outline" size={18} color={brand.forest} />
            <Text style={{ color: brand.forest, fontWeight: "700", flexShrink: 1 }}>Volver al mes actual</Text>
          </Tap>
        ) : null}
        {data ? (
          <MemberFinanceView
            data={data}
            today={today}
            tab={tab}
            agendaKind={agendaKind}
            onTab={selectTab}
            account={account}
            onAccount={setAccount}
            moves={moves}
            onMoves={setMoves}
            open={setDialog}
            pending={pending}
            onSync={session?.offline ? undefined : syncNow}
            onRemovePending={async (id: string) => {
              if (session) {
                try { await removeQueued(session.user.id, id); }
                catch { setError("No se pudo quitar la anotación del celular."); }
              }
            }}
            onMonth={(delta) => {
              const next = shiftPeriod(data.month, delta);
              setMoves(previous => ({ ...previous, category: null }));
              selectMonth(next);
            }}
          />
        ) : !error ? (
          <Text style={st.loading}>Cargando…</Text>
        ) : null}
      </Screen>
      <View style={{paddingBottom:insets.bottom,backgroundColor:"white"}}>
        {data ? <FinanceNav more={more} setMore={setMore} data={data} tab={tab} select={selectTab} /> : null}
      </View>
      {notice ? (
        <View pointerEvents="none" style={[st.notice, { bottom: insets.bottom + 76 }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {celebrate ? <SomaMascot pose={celebrate} size={60} /> : <Ionicons name="checkmark-circle" size={20} color={brand.forest} />}
          <Text style={st.noticeText}>{notice}</Text>
        </View>
      ) : null}
      {dialog && data ? <FinanceDialog dialog={dialog} data={data} today={today} send={send} get={get} onClose={() => setDialog(null)} onDone={done} onSwitch={setDialog} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  top: { backgroundColor: brand.finance, paddingHorizontal: 10, paddingBottom: 8 },
  heading: { flexShrink: 1, fontFamily: display, fontSize: 22, color: "#FFFFFF", lineHeight: 44, marginLeft: 6 },
  returnMonth: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48 },
  loading: { textAlign: "center", color: brand.muted, marginTop: 24 },
  // Flota sobre el contenido: si empujara la pantalla, un toque podría caer en otro botón.
  waiting: { color: "#754600", paddingLeft: 12, paddingVertical: 4, borderLeftWidth: 3, borderLeftColor: brand.gold, fontWeight: "600" },
  notice: { position: "absolute", left: 16, right: 16, zIndex: 10, elevation: 6, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#E4F1E7", borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, shadowColor: brand.forestDeep, shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  noticeText: { flex: 1, fontSize: 15, fontWeight: "700", color: brand.forest },
});
