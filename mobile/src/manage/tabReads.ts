import { createVisitCache } from "../offline/visitCache";
import { api, type Session } from "../api";
import { currentRevision } from "../offline/freshness";
import { loadWithCopy, peekCopy, recentCopy } from "../offline/store";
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

export { TabReads } from "./tabReadContext";

export function createTabReads() {
  // La entrega al primer montaje es independiente de las consultas compartidas.
  const pending = new Map<string, Promise<unknown>>();
  let owner: Session | undefined;
  let revision = 0;
  const admin = createVisitCache();
  const group = createVisitCache();
  let activeSlug = "";
  const listeners = new Set<(tab: GroupTab, slug: string, session: Session) => void>();
  function onWarm(listener: (tab: GroupTab, slug: string, session: Session) => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  function clear() {
    pending.clear();
    listeners.clear();
    group.clear();
    admin.clear();
    owner = undefined;
    activeSlug = "";
  }
  function select(slug: string) {
    if (slug === activeSlug) return;
    group.clear();
    activeSlug = slug;
  }
  function cache(path: string, session: Session) {
    if (/^manage\/groups\/[^/]+\/(portfolio\/(list|requests)|capital\/summary|reports\/summary|settings\/summary|roster\/list|pending)$/.test(path)) return group;
    if (session.role === "admin" && /^manage\/personal\/[a-zA-Z0-9-]+\?month=\d{4}-(0[1-9]|1[0-2])$/.test(path)) return admin;
    if (session.role === "admin" && /^manage\/(personal|business|directory\/(accounts|requests)|services)$/.test(path)) return admin;
  }
  function peek<T>(path: string, session: Session) {
    return cache(path, session)?.peek<T>(path, session);
  }
  function preview<T>(path: string, session: Session) {
    return cache(path, session)?.preview<T>(path, session);
  }
  function ready(tab: "prestamos" | "reportes" | "pagos", slug: string, session: Session) {
    if (session.offline || activeSlug !== slug) return false;
    if (tab === "pagos") {
      const { path, key } = cashRequest(slug);
      return !!recentCopy(path, session, key);
    }
    return panels[tab].every(suffix => peek("manage/groups/" + slug + "/" + suffix, session) !== undefined);
  }
  function query<T>(path: string, session: Session, reuse = false) {
    const store = cache(path, session);
    if (!store || session.offline) return api<T>(path, session);
    if (store === group) select(path.split("/")[2]);
    return store.read<T>(path, session, reuse, check =>
      api<T>(path, session, undefined, undefined, store === group ? check : undefined));
  }
  function start(path: string, request: Promise<unknown>) {
    pending.set(path, request);
    // Si se abandona la pestaña antes de montarla no habrá consumidor.
    void request.catch(() => undefined);
  }
  function prepareAdmin(path: string, session: Session, area: "finance" | "business") {
    select("");
    if (session.offline || session.role !== "admin") return;
    owner = session;
    revision = currentRevision();
    if (path === "/admin/groups") {
      if (peekCopy(session.user.id, "admin-groups")) {
        start("groups", loadWithCopy("groups", session, "admin-groups", undefined, true));
      }
      return;
    }
    const request = (key: string) => start(key, query(key, session, true));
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
    select(slug);
    if (tab === "pagos") {
      const { path, key } = cashRequest(slug);
      // Sin copia en memoria, useCopy debe poder dibujar la copia de disco.
      if (peekCopy(session.user.id, key)) start(path, loadWithCopy(path, session, key, undefined, true));
      return;
    }
    for (const suffix of panels[tab]) {
      const path = "manage/groups/" + slug + "/" + suffix;
      start(path, query(path, session, true));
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
  // La precarga no consume el turno de la pestaña visible. Solo una petición
  // especulativa a la vez, sin detalles, archivos ni formularios.
  function warm(slug: string, session: Session, loans: boolean, first: string) {
    if (session.offline) return;
    select(slug);
    const initialRevision = currentRevision();
    let stopped = false;
    const valid = () => !stopped && activeSlug === slug && currentRevision() === initialRevision;
    async function run() {
      // Con préstamos, Miembros se abre desde la cabecera y puede esperar.
      const order = loans ? [...groupPanels.filter(t => t.id !== "overview"),
        ...groupPanels.filter(t => t.id === "overview")] : groupPanels;
      for (const { id } of order) {
        if (id === first || (!loans && id === "prestamos")) continue;
        if (!valid()) return;
        try {
          if (id === "pagos") {
            const { path, key } = cashRequest(slug);
            await loadWithCopy(path, session, key, undefined, true);
          } else {
            for (const suffix of panels[id]) {
              if (!valid()) return;
              await query("manage/groups/" + slug + "/" + suffix, session, true);
            }
          }
        } catch (error) {
          // No continuar ante pérdida de acceso, desconexión o límite de peticiones.
          const status = (error as { status?: number } | null)?.status;
          if (!status || status < 500) return;
          continue;
        }
        if (!valid()) return;
        listeners.forEach(listener => listener(id, slug, session));
      }
    }
    const timer = setTimeout(() => { void run().catch(() => undefined); }, 250);
    return () => { stopped = true; clearTimeout(timer); };
  }
  function navigate(slug: string | undefined, previous: string | undefined, path: string, session: Session, area: "finance" | "business" = "finance") {
    pending.clear();
    if (!slug && session.role === "admin") slug = /^\/admin\/groups\/([a-zA-Z0-9-]+)\?/.exec(path)?.[1];
    if (!slug || !path.startsWith("/admin/groups/" + slug + "?")) return prepareAdmin(path, session, area);
    const tab = groupPanels.find(item => groupPath(slug, item.id) === path);
    if (tab && previous !== tab.id) prepare(tab.id, slug, session);
  }
  return { prepare, read, take, navigate, clear, peek, preview, query, warm, ready, onWarm };
}
