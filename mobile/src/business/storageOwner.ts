import type { Session } from "../api";

export function storageOwner(session: Session) {
  return session.managedBusinessOwner ? "managed-" + session.managedBusinessOwner : session.user.id;
}
