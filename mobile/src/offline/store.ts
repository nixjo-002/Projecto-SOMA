import { navigationWindow } from "./visitCache";
import { currentRevision } from "./freshness";
import { api, ApiError, type ReadValidation, type Session } from "../api";
import { isCashKey } from "../manage/groupAccess";
import { cashFiles, clearUser, readText, writeText } from "./files";
import { flushQueue, parseQueue, type QueuedMovement } from "./queue";

// Copia de lo último que trajo el servidor, para abrir la app sin internet, y la cola de
// movimientos por enviar (docs/app-sin-internet.md).

export type Cached<T> = { data: T; savedAt: number };

export const isConnectionError = (error: unknown) => error instanceof ApiError && error.status === 0;

// Copia en memoria de lo último que trajo el servidor, por cuenta: vive mientras el proceso de la
// app viva (también tras bloquearse), así que volver a una pantalla la muestra sin leer el archivo.
const memory = new Map<string, Cached<unknown>>();
const memoryKey = (userId: string, key: string) => `${userId}\u0000${key}`;
type ReadScope = { sessionId: string; path: string; revision: number };
const diskReads = new Map<string, Promise<Cached<unknown> | null>>();
const inflight = new Map<string, ReadScope & { promise: Promise<unknown> }>();
// Solo lecturas de navegación optan por esta ventana.
// La copia en disco nunca basta para omitir la primera actualización de una sesión.
const recent = new Map<string, ReadScope & { tag?: string }>();


function matches(scope: ReadScope | undefined, session: Session, path: string) {
  return scope?.sessionId === session.sessionId && scope.path === path && scope.revision === currentRevision();
}

export async function saveCopy(userId: string, key: string, data: unknown) {
  recent.delete(memoryKey(userId, key));
  const value = { savedAt: Date.now(), data };
  memory.set(memoryKey(userId, key), value);
  try {
    await writeText(userId, key, JSON.stringify(value));
  } catch {
    // Sin espacio o sin permiso: la app sigue, solo que sin copia para entrar sin internet.
  }
}

/** Lo que ya está en memoria, sin esperar: para el primer dibujo de una pantalla. */
export function peekCopy<T>(userId: string | undefined, key: string): Cached<T> | null {
  return userId ? ((memory.get(memoryKey(userId, key)) as Cached<T> | undefined) ?? null) : null;
}

export function recentCopy<T>(path: string, session: Session, key: string) {
  if (session.offline || !matches(recent.get(memoryKey(session.user.id, key)), session, path)) return;
  const copy = peekCopy<T>(session.user.id, key);
  if (!copy) return;
  const age = Date.now() - copy.savedAt;
  if (age >= 0 && age < navigationWindow) return copy;
}

export async function readCopy<T>(userId: string, key: string): Promise<Cached<T> | null> {
  const remembered = peekCopy<T>(userId, key);
  if (remembered) return remembered;
  const id = memoryKey(userId, key);
  const running = diskReads.get(id);
  if (running) return running as Promise<Cached<T> | null>;
  const request = readText(userId, key).then((raw) => {
    // Un 403 o la desvinculación pueden descartar la lectura mientras abre el archivo.
    if (diskReads.get(id) !== request) return null;
    const newer = peekCopy<T>(userId, key);
    if (newer) return newer;
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Cached<T>;
      if (typeof value?.savedAt !== "number" || value.data === undefined) return null;
      memory.set(id, value);
      return value;
    } catch {
      return null;
    }
  }).finally(() => {
    if (diskReads.get(id) === request) diskReads.delete(id);
  });
  diskReads.set(id, request);
  return request;
}

/** Una sola petición a la vez por cuenta y ruta: la precarga y la pantalla comparten la misma. */
function fetchShared<T>(path: string, session: Session, key: string, retry = true): Promise<T> {
  const id = memoryKey(session.user.id, key);
  const running = inflight.get(id);
  if (running && matches(running, session, path)) return running.promise as Promise<T>;
  const scope = { sessionId: session.sessionId, path, revision: currentRevision() };
  const known = recent.get(id);
  const copy = peekCopy<T>(session.user.id, key);
  const validation: ReadValidation<T> = {};
  if (known?.tag && copy && matches(known, session, path)) {
    validation.previous = { tag: known.tag, data: copy.data };
  }
  recent.delete(id);
  const request: Promise<T> = api<T>(path, session, undefined, undefined, validation)
    .then((data): T | Promise<T> => {
      const latest = inflight.get(id);
      if (latest?.promise !== request) {
        if (latest && matches(latest, session, path)) return latest.promise as Promise<T>;
        const current = peekCopy<T>(session.user.id, key);
        if (current && matches(recent.get(id), session, path)) return current.data;
        throw new ApiError("La consulta ya no está vigente.", 409, "READ_SUPERSEDED");
      }
      // Un pago o préstamo confirmado durante la lectura invalida también la respuesta en vuelo.
      if (scope.revision !== currentRevision()) {
        if (retry) return fetchShared<T>(path, session, key, false);
        throw new ApiError("Los saldos cambiaron durante la consulta. Actualiza nuevamente.", 409);
      }
      if (validation.unchanged) {
        memory.set(id, { data, savedAt: Date.now() });
      } else {
        void saveCopy(session.user.id, key, data);
      }
      recent.set(id, { ...scope, tag: validation.tag });
      return data;
    })
    .catch((error) => {
      if (inflight.get(id)?.promise === request && error instanceof ApiError && error.status === 403) {
        diskReads.delete(id);
        memory.delete(id);
        void writeText(session.user.id, key, null).catch(() => undefined);
      }
      throw error;
    })
    .finally(() => {
      if (inflight.get(id)?.promise === request) inflight.delete(id);
    });
  inflight.set(id, { ...scope, promise: request });
  return request;
}

/**
 * Pide al servidor y guarda la copia. Mientras llega, `onCopy` recibe al instante la última copia
 * (de memoria o del celular) para dibujar sin esperar; la respuesta nueva la reemplaza. Sin conexión
 * (o entrando sin internet) devuelve esa copia con la hora en que se guardó. Sin copia, el error de
 * conexión sigue su curso.
 */
export async function loadWithCopy<T>(
  path: string,
  session: Session,
  key: string,
  onCopy?: (copy: Cached<T>) => void,
  reuseRecent = false,
): Promise<{ data: T; savedAt: number | null }> {
  if (session.offline) {
    const copy = await readCopy<T>(session.user.id, key);
    if (copy) return copy;
    throw new ApiError("No hay una copia guardada para consultar sin conexión.", 0, "OFFLINE");
  }
  const fresh = reuseRecent && recentCopy<T>(path, session, key);
  if (fresh) return { data: fresh.data, savedAt: null };
  let settled = false;
  const request = fetchShared<T>(path, session, key);
  // La copia solo se dibuja si llega antes que la respuesta.
  void request.then(
    () => (settled = true),
    () => (settled = true),
  );
  if (onCopy) {
    void readCopy<T>(session.user.id, key).then((copy) => {
      if (copy && !settled) onCopy(copy);
    });
  }
  try {
    const data = await request;
    return { data, savedAt: null };
  } catch (error) {
    if (!isConnectionError(error)) throw error;
    const copy = await readCopy<T>(session.user.id, key);
    if (!copy) throw error;
    return copy;
  }
}

/** Trae por detrás lo que el socio probablemente abrirá, para que aparezca al instante. */
export function prefetch(path: string, session: Session, key: string) {
  if (session.offline) return;
  void fetchShared(path, session, key).catch(() => undefined);
}

/** Retira solo la Caja del grupo revocado, incluso las lecturas que aún no terminan. */
export async function forgetCash(userId: string, slug: string) {
  const keys = new Set<string>();
  const prefix = memoryKey(userId, "");
  for (const map of [memory, recent, inflight, diskReads]) {
    for (const id of map.keys()) {
      if (!id.startsWith(prefix)) continue;
      const key = id.slice(prefix.length);
      if (!isCashKey(key, slug)) continue;
      map.delete(id);
      keys.add(key);
    }
  }
  for (const key of cashFiles(userId)) if (isCashKey(key, slug)) keys.add(key);
  await Promise.all([...keys].map(key => writeText(userId, key, null)));
}

// --- Cola ---

const QUEUE = "queue";
const flushing = new Map<string, Promise<number>>();
const writes = new Map<string, Promise<unknown>>();
const listeners = new Set<(userId: string, items: QueuedMovement[]) => void>();

export function watchQueue(listener: (userId: string, items: QueuedMovement[]) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Solo se serializa el acceso al archivo. La red nunca bloquea una anotación nueva.
function serialize<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const previous = writes.get(userId) ?? Promise.resolve();
  const next = previous.then(work, work).finally(() => {
    if (writes.get(userId) === next) writes.delete(userId);
  });
  writes.set(userId, next);
  return next;
}

export async function loadQueue(userId: string): Promise<QueuedMovement[]> {
  return parseQueue(await readText(userId, QUEUE));
}

function updateQueue(userId: string, change: (items: QueuedMovement[]) => QueuedMovement[]) {
  return serialize(userId, async () => {
    const queue = change(await loadQueue(userId));
    await writeText(userId, QUEUE, queue.length ? JSON.stringify(queue) : null);
    for (const listener of listeners) listener(userId, queue);
    return queue;
  });
}

export function enqueueMovement(userId: string, body: QueuedMovement["body"]) {
  return updateQueue(userId, queue => queue.some(item => item.id === body.requestId)
    ? queue : [...queue, { id: body.requestId, createdAt: Date.now(), body }]);
}

export function removeQueued(userId: string, id: string) {
  return updateQueue(userId, queue => queue.filter(item => item.id !== id || !item.error));
}

/** Manda lo pendiente con una sesión real; devuelve cuántos se enviaron. Un envío a la vez. */
export function sendQueued(session: Session): Promise<number> {
  if (session.offline) return Promise.resolve(0);
  const userId = session.user.id;
  const running = flushing.get(userId);
  if (running) return running;
  const request = (async () => {
    const queue = await serialize(userId, () => loadQueue(userId));
    if (!queue.some(item => !item.error)) return 0;
    const result = await flushQueue(queue, async (item) => {
      try {
        await api("personal/transactions", session, item.body);
        return { ok: true };
      } catch (error) {
        const retry =
          !(error instanceof ApiError) || error.status === 0 || error.status === 401 || error.status >= 500;
        return { ok: false, retry, message: error instanceof Error ? error.message : "No se pudo enviar." };
      }
    });
    // Lo que se anotó mientras se enviaba también se conserva.
    const known = new Set(queue.map(item => item.id));
    const left = new Map(result.left.map(item => [item.id, item]));
    await updateQueue(userId, latest => latest.flatMap(item =>
      known.has(item.id) ? left.get(item.id) ?? [] : item));
    return result.sent;
  })().finally(() => {
    flushing.delete(userId);
  });
  flushing.set(userId, request);
  return request;
}

/** Al desvincular la cuenta: se borra lo guardado de ella, en el celular y en memoria. */
export async function forgetOfflineData(userId: string) {
  for (const map of [memory, recent, inflight, diskReads]) {
    for (const key of map.keys()) if (key.startsWith(`${userId}\u0000`)) map.delete(key);
  }
  await serialize(userId, () => clearUser(userId));
}
