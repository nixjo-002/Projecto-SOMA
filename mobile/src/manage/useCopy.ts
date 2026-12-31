import { TabReads } from "./tabReads";
import { useContext, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type Session } from "../api";
import { loadWithCopy, peekCopy } from "../offline/store";

/**
 * Datos de una pantalla de gestión: se dibuja al instante la última copia (memoria o celular) y
 * la respuesta del servidor la reemplaza; `refreshKey` pide de nuevo. Un 401 cierra la sesión.
 */
export function useCopy<T>(session: Session, request: { path: string; key: string } | null, refreshKey: number, onSessionEnd: () => void) {
  const { take } = useContext(TabReads);
  const userId = session.user.id;
  const initial = () => request ? peekCopy<T>(userId, request.key) : null;
  const [value, setValue] = useState<{ data: T; savedAt: number | null } | null>(initial);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<number | null>(null);
  const verified = verifiedAt === refreshKey && !refreshing && !error && value?.savedAt === null && !session.offline;
  const identity = JSON.stringify([userId, session.sessionId, session.offline, request?.key, request?.path]);
  const [shownKey, setShownKey] = useState(identity);
  if (shownKey !== identity) {
    setShownKey(identity);
    setRefreshing(false);
    setVerifiedAt(null);
    setError("");
    setValue(initial());
  }
  const generation = useRef(0);
  const path = request?.path;
  const key = request?.key;
  const load = useCallback(async () => {
    const id = ++generation.current;
    const active = () => generation.current === id;
    if (!path || !key) return;
    try {
      const value = await (take<{ data: T; savedAt: number | null }>(path, session) ??
        loadWithCopy<T>(path, session, key, (copy) => active() && setValue(copy)));
      if (active()) {
        setValue(value);
        setVerifiedAt(refreshKey);
        setError("");
      }
    } catch (err) {
      if (!active()) return;
      if (err instanceof ApiError && [401, 403, 404].includes(err.status)) setValue(null);
      if (err instanceof ApiError && err.status === 401) onSessionEnd();
      else setError(err instanceof Error ? err.message : "No se pudo cargar la información.");
    } finally {
      if (active()) setRefreshing(false);
    }
  }, [take, path, key, session, onSessionEnd, refreshKey]);
  useEffect(() => {
    const requests = generation;
    void load();
    return () => { requests.current++; };
  }, [load, refreshKey]);
  const refresh = () => {
    if (!path || !key) return;
    setRefreshing(true);
    void load();
  };
  const refreshAfterWrite = () => {
    // Mantener la lista y su posición. Solo una lectura nueva habilita los cobros.
    setVerifiedAt(null);
    setError("");
    void load();
  };
  const checking = !session.offline && (refreshing || (!error && verifiedAt !== refreshKey));
  return { checking, refreshAfterWrite, data: value?.data ?? null, savedAt: value?.savedAt ?? null, verified, error, refreshing, refresh };
}

