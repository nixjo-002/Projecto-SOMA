import type { Session } from "../api";
import { currentRevision } from "../offline/freshness";

// Solo vive mientras el grupo está abierto. No escribe en el disco del teléfono.
export function groupPages() {
  const pages = new Map<
    string,
    {
      session: Session;
      refresh: number;
      revision: number;
      time: number;
      value?: { data: unknown };
      pending?: Promise<unknown>;
    }
  >();
  function active(path: string, session: Session, refresh: number) {
    const page = pages.get(path);
    if (
      !page ||
      session.offline ||
      page.session !== session ||
      page.refresh !== refresh ||
      page.revision !== currentRevision()
    )
      return;
    const age = Date.now() - page.time;
    if (page.pending || (age >= 0 && age < 10_000)) return page;
  }
  return {
    peek<T>(path: string, session: Session, refresh: number) {
      return active(path, session, refresh)?.value as { data: T } | undefined;
    },
    read<T>(path: string, session: Session, refresh: number, fetch: () => Promise<T>) {
      const existing = active(path, session, refresh);
      if (existing?.pending) return existing.pending as Promise<T>;
      if (existing?.value) return Promise.resolve(existing.value.data as T);
      const revision = currentRevision();
      const pending = fetch()
        .then((data) => {
          if (pages.get(path)?.pending === pending)
            pages.set(path, { session, refresh, revision, time: Date.now(), value: { data } });
          return data;
        })
        .catch((error) => {
          if (pages.get(path)?.pending === pending) pages.delete(path);
          throw error;
        });
      pages.set(path, { session, refresh, revision, time: Date.now(), pending });
      return pending;
    },
  };
}
