import { createContext } from "react";
import { api, type Session } from "../api";
import { currentRevision } from "../offline/freshness";
import { loadWithCopy, peekCopy } from "../offline/store";
import { groupPanels, groupPath } from "../management";
import { cashRequest } from "./types";

const panels = {
  prestamos: ["portfolio/list", "portfolio/requests"],
  reportes: ["reports/summary"],
  config: ["settings/summary"],
  overview: ["roster/list"],
  pagos: [],
} as const;

export type GroupTab = keyof typeof panels;

// Una entrega por toque confirmado. No se conservan respuestas entre visitas.
export function createTabReads() {
  const pending = new Map<string, Promise<unknown>>();
  let owner: Session | undefined;
  let revision = 0;
  function prepare(tab: GroupTab, slug: string, session: Session) {
    pending.clear();
    owner = session;
    revision = currentRevision();
    if (session.offline) return;
    const start = (path: string, request: Promise<unknown>) => {
      pending.set(path, request);
      // Si se abandona la pestaña antes de montarla no habrá consumidor.
      void request.catch(() => undefined);
    };
    if (tab === "pagos") {
      const { path, key } = cashRequest(slug);
      // Sin copia en memoria, useCopy debe poder dibujar la copia de disco.
      if (peekCopy(session.user.id, key)) start(path, loadWithCopy(path, session, key));
      return;
    }
    for (const suffix of panels[tab]) {
      const path = "manage/groups/" + slug + "/" + suffix;
      start(path, api(path, session));
    }
  }
  function take<T>(path: string, session: Session) {
    const request = pending.get(path);
    pending.delete(path);
    if (owner === session && revision === currentRevision()) return request as Promise<T> | undefined;
  }
  function read<T>(path: string, session: Session) {
    return take<T>(path, session) ?? api<T>(path, session);
  }
  function navigate(slug: string | undefined, previous: string | undefined, path: string, session: Session) {
    pending.clear();
    if (!slug) return;
    const tab = groupPanels.find(item => groupPath(slug, item.id) === path);
    if (tab && previous !== tab.id) prepare(tab.id, slug, session);
  }
  return { prepare, read, take, navigate, clear: () => pending.clear() };
}

export const TabReads = createContext<Pick<ReturnType<typeof createTabReads>, "read" | "take">>({
  read: api,
  take: () => undefined,
});
