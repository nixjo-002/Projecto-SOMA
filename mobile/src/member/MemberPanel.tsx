import { createContext, useCallback, useContext, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { Group } from "../api";
import { useSession } from "../sessionContext";
import { groupRequest, sessionEndMessage } from "./useMemberGroup";
import { loadWithCopy, peekCopy, readCopy } from "../offline/store";
import type { MemberGroupView } from "./types";
import type { Summary, Summaries } from "./panelGroups";

function usePanelData() {
  const { session, signOut, syncVersion } = useSession();
  const [groups, setGroups] = useState<Group[] | null>(() => peekCopy<Group[]>(session?.user.id, "groups")?.data ?? null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [summaries, setSummaries] = useState<Summaries>(() => {
    const result: Summaries = {};
    for (const group of groups ?? []) {
      const copy = peekCopy<MemberGroupView>(session?.user.id, groupRequest(group.slug).key);
      if (copy) result[group.id] = copy;
    }
    return result;
  });
  const generation = useRef(0);
  const load = useCallback(async (manual = false) => {
    if (!session) return;
    const id = ++generation.current;
    const active = () => id === generation.current;
    setRefreshing(manual);
    function handleError(err: unknown) {
      if (!active()) return;
      const ended = sessionEndMessage(err);
      if (ended) void signOut(ended);
      else setError(err instanceof Error ? err.message : "No se pudo actualizar la información.");
    }
    setError("");
    let listReady = false;
    try {
      const list = await loadWithCopy<Group[]>("groups", session, "groups", (copy) => {
        if (active()) {
          setGroups(copy.data);
          // Leer el disco mientras responde la red sin anunciar un fallo de conexión.
          for (const group of copy.data) {
            const { key } = groupRequest(group.slug);
            void readCopy<MemberGroupView>(session.user.id, key).then((cached) => {
              if (cached && active() && !listReady) {
                setSummaries((previous) => ({ ...previous, [group.id]: cached }));
              }
            }).catch(() => undefined);
          }
        }
      });
      if (!active()) return;
      listReady = true;
      setGroups(list.data);
      setSavedAt(list.savedAt);

      const account = session;
      // La misma petición que precargaba cada grupo ahora alimenta también su tarjeta.
      async function loadGroup(group: Group) {
        const { key, path } = groupRequest(group.slug);
        const update = (value: Summary | null) => {
          if (active()) setSummaries((previous) => ({ ...previous, [group.id]: value }));
        };
        try {
          update(await loadWithCopy<MemberGroupView>(path, account, key, update));
        } catch (err) {
          update(null);
          if (sessionEndMessage(err)) handleError(err);
        }
      }
      // Limitar las descargas simultáneas cuando el socio pertenece a muchos grupos.
      const pending = list.data.values();
      async function worker() {
        for (const group of pending) {
          if (!active()) return;
          await loadGroup(group);
        }
      }
      await Promise.all([worker(), worker(), worker()]);
    } catch (err) {
      handleError(err);
    } finally {
      if (active()) setRefreshing(false);
    }
  }, [session, signOut]);
  useFocusEffect(useCallback(() => {
    void load();
    return () => { generation.current++; };
    // Al sincronizar movimientos sin conexión también se actualiza el resumen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, syncVersion]));
  const [recent, setRecent] = useState<string>();
  return { groups, summaries, savedAt, refreshing, error, recent, setRecent,
    offline: !!session?.offline || !!savedAt, refresh: () => void load(true) };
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
