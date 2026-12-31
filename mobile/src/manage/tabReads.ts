export { TabReads } from "./tabReadContext";
import { api, type ReadValidation, type Session } from "../api";
import { currentRevision } from "../offline/freshness";
import { loadWithCopy, peekCopy } from "../offline/store";
import { barOrder, ordered, type Orders } from "../tabOrder";
import { managementPanels, groupPanels, groupPath } from "../management";
import { cashRequest } from "./types";

export function adminLanding(orders: Orders) {
  const [first] = ordered(managementPanels.map(tab => tab.id), barOrder("admin", orders));
  return managementPanels.find(tab => tab.id === first)!.path;
}

const panels = {
  prestamos: ["portfolio/list", "portfolio/requests"],
  reportes: ["reports/summary"],
  config: ["settings/summary"],
  overview: ["roster/list"],
  pagos: [],
} as const;

export type GroupTab = keyof typeof panels;

// Una entrega por toque. Cada visita consulta al servidor, incluso si ya se conoce la versión.
export function createTabReads() {
  const pending = new Map<string, Promise<unknown>>();
  let owner: Session | undefined;
  let revision = 0;
  // Una referencia por ruta del grupo actual. Solo un 304 autorizado puede reutilizarla.
  const known = new Map<string, { tag: string; data: unknown }>();
  let scope = "";
  function clear() {
    pending.clear();
    known.clear();
    owner = undefined;
    scope = "";
  }
  async function query<T>(path: string, session: Session): Promise<T> {
    const match = /^manage\/groups\/([^/]+)\/(?:portfolio\/(?:list|requests)|reports\/summary)$/.exec(path);
    if (!match) return api<T>(path, session);
    const key = JSON.stringify([session.user.id, session.sessionId, match[1], currentRevision()]);
    if (scope !== key) {
      known.clear();
      scope = key;
    }
    const check: ReadValidation<T> = { previous: known.get(path) as ReadValidation<T>["previous"] };
    known.delete(path);
    const result = await api<T>(path, session, undefined, undefined, check);
    if (scope === key && check.tag) known.set(path, { tag: check.tag, data: result });
    return result;
  }
  function start(path: string, request: Promise<unknown>) {
    pending.set(path, request);
    // Si se abandona la pestaña antes de montarla no habrá consumidor.
    void request.catch(() => undefined);
  }
  function prepareAdmin(path: string, session: Session, area: "finance" | "business") {
    clear();
    if (session.offline || session.role !== "admin") return;
    owner = session;
    revision = currentRevision();
    if (path === "/admin/groups") {
      if (peekCopy(session.user.id, "admin-groups")) {
        start("groups", loadWithCopy("groups", session, "admin-groups"));
      }
      return;
    }
    const request = (key: string) => start(key, api(key, session));
    if (path === "/admin") {
      request("manage/directory/accounts");
      request("manage/directory/requests");
    } else if (path === "/admin/personal") {
      request(area === "business" ? "manage/business" : "manage/personal");
    } else if (path === "/admin/subscriptions") {
      request("manage/services");
    }
  }
  function prepare(tab: GroupTab, slug: string, session: Session) {
    pending.clear();
    owner = session;
    revision = currentRevision();
    if (session.offline) return;
    if (tab === "pagos") {
      const { path, key } = cashRequest(slug);
      // Sin copia en memoria, useCopy debe poder dibujar la copia de disco.
      if (peekCopy(session.user.id, key)) start(path, loadWithCopy(path, session, key));
      return;
    }
    for (const suffix of panels[tab]) {
      const path = "manage/groups/" + slug + "/" + suffix;
      start(path, query(path, session));
    }
  }
  function take<T>(path: string, session: Session) {
    const request = pending.get(path);
    pending.delete(path);
    if (owner === session && revision === currentRevision()) return request as Promise<T> | undefined;
  }
  function read<T>(path: string, session: Session) {
    return take<T>(path, session) ?? query<T>(path, session);
  }
  function navigate(slug: string | undefined, previous: string | undefined, path: string, session: Session, area: "finance" | "business" = "finance") {
    pending.clear();
    if (!slug || !path.startsWith("/admin/groups/" + slug + "?")) return prepareAdmin(path, session, area);
    const tab = groupPanels.find(item => groupPath(slug, item.id) === path);
    if (tab && previous !== tab.id) prepare(tab.id, slug, session);
  }
  return { prepare, read, take, navigate, clear };
}
