import { TabReads } from "./tabReadContext";
import { useContext, useCallback, useEffect, useState } from "react";
import { ApiError, type Session } from "../api";

type Mode = "initial" | "pull" | "saved" | "background";
type Panel<T> = {
  scope: string;
  data?: T;
  error?: string;
  denied?: boolean;
  mode?: Mode;
  revision: number;
  confirmed?: string | number;
  unconfirmed?: boolean;
  preview?: boolean;
};

export function beginRead<T>(previous: Panel<T>, scope: string, mode: Mode): Panel<T> {
  const same = previous.scope === scope;
  return {
    scope,
    data: same ? previous.data : undefined,
    mode,
    revision: previous.revision + 1,
    preview: same && previous.preview,
    unconfirmed: mode === "saved" || (same && previous.unconfirmed),
  };
}

export function accessLost(error: unknown) {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}

export function failRead<T>(state: Panel<T>, error: unknown): Panel<T> {
  const denied = accessLost(error);
  return {
    ...state,
    mode: undefined,
    denied,
    data: denied ? undefined : state.data,
    error: error instanceof Error && error.message ? error.message : "No se pudo actualizar.",
  };
}

export function panelVerified<T>(panel: Panel<T>, version: string | number, enabled: boolean) {
  return enabled && panel.data !== undefined && !panel.preview && !panel.error && !panel.mode && panel.confirmed === version;
}

// Conservar la última lectura en pantalla solo dentro de la misma sesión y consulta.
// Un guardado pendiente de verificar impide volver a operar con el saldo anterior.
export function usePanelRead<T>(session: Session, path: string, end: () => void, version: string | number = 0, enabled = true) {
  const { take, peek, preview, query } = useContext(TabReads);
  const scope = JSON.stringify([session.user.id, session.sessionId, session.role, session.offline, path]);
  function initialPanel(): Panel<T> {
    const ready = enabled ? peek<T>(path, session) : undefined;
    const data = ready ?? (enabled ? preview<T>(path, session) : undefined);
    return { scope, revision: 0, data, preview: data !== undefined && ready === undefined,
      mode: data === undefined ? "initial" : undefined };
  }
  const [state, set] = useState<Panel<T>>(initialPanel);
  const [finish] = useState(() => end);
  const refresh = useCallback((mode: Mode = "pull") => {
    set(previous => previous.scope === scope ? beginRead(previous, scope, mode) : previous);
  }, [scope]);
  const { revision } = state;
  useEffect(() => {
    if (!path || !enabled) return;
    let live = true;
    const current = (s: Panel<T>) => s.scope === scope && s.revision === revision;
    const initial = revision === 0 ? take<T>(path, session) : undefined;
    (initial ?? query<T>(path, session, revision === 0)).then(data => {
      if (live) set(s => current(s) ? { scope, revision, data, confirmed: version } : s);
    }).catch(error => {
      if (!live) return;
      set(s => current(s) ? failRead(s, error) : s);
      if (error instanceof ApiError && error.status === 401) finish();
    });
    return () => { live = false; };
  }, [session, scope, path, revision, finish, version, enabled, take, query]);

  const panel = state.scope === scope ? state : initialPanel();
  if (panel !== state) set(panel);
  else if (!enabled && panel.confirmed !== undefined) set({ ...panel, confirmed: undefined });
  return {
    denied: !!panel.denied,
    data: panel.data, error: panel.error ?? "", refresh,
    pulling: panel.mode === "pull",
    busy: !!panel.mode && panel.mode !== "background",
    blocked: !!panel.unconfirmed || !!panel.preview,
    previewing: !!panel.preview && !panel.unconfirmed,
    verified: panelVerified(panel, version, enabled),
  };
}
