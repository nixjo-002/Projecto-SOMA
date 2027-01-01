import { copyStatus } from "./copyStatus";
import { TabReads } from "./tabReads";
import { useContext, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type Session } from "../api";
import { loadWithCopy, peekCopy, recentCopy } from "../offline/store";

/**
 * Datos de una pantalla de gestión: se dibuja al instante la última copia (memoria o celular) y
 * la respuesta del servidor la reemplaza; `refreshKey` pide de nuevo. Un 401 cierra la sesión.
 */
export function useCopy<T>(session: Session, request: { path: string; key: string } | null, refreshKey: number, onSessionEnd: () => void, preparing = false) {
  const { take } = useContext(TabReads);
  const userId = session.user.id;
  const initial = () => request ? peekCopy<T>(userId, request.key) : null;
  const [value, setValue] = useState<{ data: T; savedAt: number | null } | null>(initial);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<number | null>(null);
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
  const navigation = key === "admin-groups" || !!path?.endsWith("/cash");
  const load = useCallback(async (force = false) => {
    const id = ++generation.current;
    const active = () => generation.current === id;
    if (!path || !key) return;
    try {
      const initial = force ? undefined : take<{ data: T; savedAt: number | null }>(path, session);
      const value = await (initial ?? loadWithCopy<T>(path, session, key,
        copy => active() && setValue(previous => previous ?? copy), navigation && !force));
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
  }, [take, path, key, navigation, session, onSessionEnd, refreshKey]);
  useEffect(() => {
    if (preparing) return;
    const requests = generation;
    void load();
    return () => { requests.current++; };
  }, [load, refreshKey, preparing]);
  const refresh = () => {
    if (!path || !key) return;
    setRefreshing(true);
    void load(true);
  };
  const refreshAfterWrite = () => {
    // Mantener la lista y su posición. Solo una lectura nueva habilita los cobros.
    setVerifiedAt(null);
    setError("");
    void load(true);
  };
  const recent = navigation && path && key ? recentCopy<T>(path, session, key) : undefined;
  const ready = !!recent && recent.data === value?.data && !error && !refreshing;
  const { checking, verified, bannerAt } = copyStatus(ready ? null : value?.savedAt, ready || verifiedAt === refreshKey, refreshing, !!session.offline, error);
  return { checking, refreshAfterWrite, data: value?.data ?? null, savedAt: bannerAt, verified, error, refreshing, refresh };
}

