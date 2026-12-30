import { AppState } from "react-native";
import { prepareNotices } from "./noticePermission";
import { syncLocalNotices, syncCourtesies } from "./localNotices";
import { useGroupNotices } from "./GroupNotices";
import { useManaged } from "./Managed";
import { useServices } from "./useServices";
import { replaceReminders, replaceServiceAlarms } from "./reminders";
import { restoreBackground } from "./backgroundNotices";
import { useEffect, createContext, useCallback, useContext, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ApiError } from "../api";
import { useSession } from "../sessionContext";
import { groupRequest, sessionEndMessage } from "./useMemberGroup";
import { loadWithCopy, peekCopy, readCopy } from "../offline/store";
import type { MemberGroupView } from "./types";
import type { PanelGroup, Summaries } from "./panelGroups";

function usePanelData() {
  const { session, signOut, syncVersion } = useSession();
  const [groups, setGroups] = useState<PanelGroup[] | null>(
    () => peekCopy<PanelGroup[]>(session?.user.id, "groups")?.data ?? null,
  );
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [summaries, setSummaries] = useState<Summaries>(() => {
    const result: Summaries = {};
    for (const group of groups ?? []) {
      if (group.card) {
        result[group.id] = { data: group.card, savedAt: null };
        continue;
      }
      const copy = peekCopy<MemberGroupView>(session?.user.id, groupRequest(group.slug).key);
      if (copy) result[group.id] = copy;
    }
    return result;
  });
  const displayed = useRef<{ rows: PanelGroup[] | null; savedAt: number | null }>({ rows: groups, savedAt });
  const generation = useRef(0);
  const scheduled = useRef<PanelGroup[] | null>(null);
  const load = useCallback(
    async (manual = false) => {
      if (!session) return;
      const id = ++generation.current;
      const active = () => id === generation.current;
      setRefreshing(manual);
      function handleError(err: unknown) {
        if (!active()) return;
        if (err instanceof ApiError && err.status === 403) display([], null);
        const ended = sessionEndMessage(err);
        if (ended) void signOut(ended);
        else setError(err instanceof Error ? err.message : "No se pudo actualizar la información.");
      }
      setError("");
      function display(rows: PanelGroup[], savedAt: number | null) {
        if (displayed.current.rows === rows && displayed.current.savedAt === savedAt) return;
        displayed.current = { rows, savedAt };
        setGroups(rows);
        setSavedAt(savedAt);
        const cards: Summaries = {};
        for (const group of rows) {
          if (group.card) cards[group.id] = { data: group.card, savedAt };
        }
        setSummaries(cards);
      }
      try {
        const list = await loadWithCopy<PanelGroup[]>("member/panel", session, "groups", (copy) => {
          if (active()) display(copy.data, null);
        }, !manual);
        if (!active()) return;
        display(list.data, list.savedAt);
        if (!list.savedAt && scheduled.current !== list.data) {
          scheduled.current = list.data;
          void syncLocalNotices(session, list.data).catch(() => {});
        }
        // Una copia anterior a las tarjetas compactas puede seguir disponible sin conexión.
        if (list.savedAt && list.data.some((group) => !group.card)) {
          const legacy: Summaries = {};
          for (const group of list.data) {
            if (!active()) return;
            if (!group.card)
              legacy[group.id] = await readCopy<MemberGroupView>(session.user.id, groupRequest(group.slug).key);
          }
          if (active()) setSummaries((cards) => ({ ...cards, ...legacy }));
        }
      } catch (err) {
        handleError(err);
      } finally {
        if (active()) setRefreshing(false);
      }
    },
    [session, signOut],
  );
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
      // Al sincronizar movimientos sin conexión también se actualiza el resumen.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, syncVersion]),
  );
  const [allowed, permit] = useState(false);
  useGroupNotices(session, groups, load, allowed);
  const accounts = useManaged(!!session?.offline || !!savedAt, groups);
  const services = useServices(session, groups?.length ?? 0, accounts.managed.length);
  useEffect(() => {
    if (!session || session.offline) return;
    let live = true;
    const prepare = () => void prepareNotices().then((ok) => {
      if (!live) return;
      permit(ok);
      if (ok) void restoreBackground(session.user.id).catch(() => {});
    }).catch(() => {});
    prepare();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") prepare();
    });
    return () => { live = false; listener.remove(); };
  }, [session]);
  useEffect(() => {
    if (!allowed || !session || session.offline) return;
    if (groups && !savedAt) void replaceReminders(session.user.id, groups).catch(() => {});
  }, [allowed, session, groups, savedAt]);
  useEffect(() => {
    if (!allowed || !session || session.offline) return;
    if (services.data) void syncCourtesies(session.user.id, services.data.plans).catch(() => {});
    if (services.data) void replaceServiceAlarms(session.user.id, services.data.plans).catch(() => {});
  }, [allowed, session, services.data]);
  const [recent, setRecent] = useState<string>();
  return {
    groups,
    summaries,
    accounts,
    services,
    savedAt,
    refreshing,
    error,
    recent,
    setRecent,
    offline: !!session?.offline || !!savedAt,
    refresh: () => { void load(true); void services.reload(); },
  };
}

const PanelContext = createContext<ReturnType<typeof usePanelData> | null>(null);

export function MemberPanel({ children }: { children: React.ReactNode }) {
  const value = usePanelData();
  return <PanelContext.Provider value={value}>{children}</PanelContext.Provider>;
}

export function usePanel() {
  const panel = useContext(PanelContext);
  if (!panel) throw new Error("Falta el panel de socio");
  return panel;
}
