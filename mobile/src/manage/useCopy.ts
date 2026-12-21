import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type Session } from "../api";
import { loadWithCopy, peekCopy } from "../offline/store";

/**
 * Datos de una pantalla de gestión: se dibuja al instante la última copia (memoria o celular) y
 * la respuesta del servidor la reemplaza; `refreshKey` pide de nuevo. Un 401 cierra la sesión.
 */
export function useCopy<T>(session: Session, request: { path: string; key: string } | null, refreshKey: number, onSessionEnd: () => void) {
  const userId = session.user.id;
  const [data, setData] = useState<T | null>(() => (request ? peekCopy<T>(userId, request.key)?.data ?? null : null));
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  // Otro socio en la misma hoja: se ve su copia (si hay) en vez de la del anterior.
  const identity = request ? JSON.stringify([userId, request.key]) : null;
  const [shownKey, setShownKey] = useState(identity);
  if (shownKey !== identity) {
    setShownKey(identity);
    setRefreshing(false);
    setError("");
    setData(request ? peekCopy<T>(userId, request.key)?.data ?? null : null);
  }
  const generation = useRef(0);
  const path = request?.path;
  const key = request?.key;
  const load = useCallback(async () => {
    const id = ++generation.current;
    const active = () => generation.current === id;
    if (!path || !key) return;
    try {
      const value = await loadWithCopy<T>(path, session, key, (copy) => active() && setData((current) => current ?? copy.data));
      if (active()) {
        setData(value.data);
        setError("");
      }
    } catch (err) {
      if (!active()) return;
      if (err instanceof ApiError && err.status === 403) setData(null);
      if (err instanceof ApiError && err.status === 401) onSessionEnd();
      else setError(err instanceof Error ? err.message : "No se pudo cargar la información.");
    } finally {
      if (active()) setRefreshing(false);
    }
  }, [path, key, session, onSessionEnd]);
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
  return { data, error, refreshing, refresh };
}

