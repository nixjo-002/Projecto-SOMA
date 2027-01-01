import type { Session } from "../api";
import { currentRevision } from "./freshness";

export const navigationWindow = 10_000;

// Solo memoria. La instancia pertenece al panel de administración o al grupo
// de un socio. No comparte resultados entre sesiones, ni siquiera del mismo usuario.
export function createVisitCache(limit = 12) {
  type Snapshot = { data: unknown; at: number; tag?: string };
  type Entry = { value?: Snapshot; request?: Promise<unknown> };
  const entries = new Map<string, Entry>();
  let owner: Session | undefined;
  let revision = -1;

  function clear() {
    entries.clear();
    owner = undefined;
  }
  // Solo para dibujar mientras se valida. Nunca autoriza operaciones ni omite la red.
  function preview<T>(path: string, session: Session) {
    if (session.offline || session !== owner || revision !== currentRevision()) return;
    return entries.get(path)?.value?.data as T | undefined;
  }
  function peek<T>(path: string, session: Session) {
    if (session.offline || session !== owner || revision !== currentRevision()) return;
    const snapshot = entries.get(path)?.value;
    if (!snapshot || entries.get(path)?.request) return;
    const age = Date.now() - snapshot.at;
    if (age >= 0 && age < navigationWindow) return snapshot.data as T;
  }
  function read<T>(path: string, session: Session, reuse: boolean,
    fetch: (check: { previous?: { tag: string; data: T }; tag?: string }) => Promise<T>,
  ): Promise<T> {
    if (session.offline) return Promise.reject(new Error("Necesitas conexión para consultar estos datos."));
    if (owner !== session || revision !== currentRevision()) {
      clear();
      owner = session;
      revision = currentRevision();
    }
    const old = entries.get(path);
    if (old?.request) return old.request as Promise<T>;
    const ready = reuse ? peek<T>(path, session) : undefined;
    if (ready !== undefined) return Promise.resolve(ready);
    const check = { previous: old?.value?.tag
      ? { tag: old.value.tag, data: old.value.data as T } : undefined, tag: undefined as string | undefined };
    const entry: Entry = { value: old?.value };
    entries.delete(path);
    if (entries.size >= limit) entries.delete(entries.keys().next().value!);
    entries.set(path, entry);
    entry.request = fetch(check).then(data => {
      if (entries.get(path) !== entry || revision !== currentRevision()) {
        throw new Error("La consulta ya no está vigente. Actualiza para continuar.");
      }
      entry.value = { data, tag: check.tag, at: Date.now() };
      return data;
    }).catch(error => {
      entry.value = undefined;
      throw error;
    }).finally(() => {
      entry.request = undefined;
      if (!entry.value && entries.get(path) === entry) entries.delete(path);
    });
    return entry.request as Promise<T>;
  }
  return { clear, peek, preview, read };
}
