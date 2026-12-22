import type { Session } from "../api";

type Denial = (session: Session, path: string) => void;
const listeners = new Set<Denial>();

export function watchGroupDenials(session: Session, slug: string, denied: () => void) {
  const listener: Denial = (source, path) => {
    if (source.sessionId !== session.sessionId || source.user.id !== session.user.id) return;
    const [area, section, group] = path.split("?")[0].split("/");
    if (area === "manage" && (section === "groups" || section === "results") && group === slug) denied();
  };
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifyGroupDenial(session: Session, path: string) {
  if (session.role === "user") for (const listener of listeners) listener(session, path);
}

export function isCashKey(key: string, slug: string) {
  const root = `cash-${slug}`;
  return key === root || (key.startsWith(root + "-") &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(key.slice(root.length + 1)));
}
