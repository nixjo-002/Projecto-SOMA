import type { LinkedAccount } from "./model";
import type { BiometricSupport } from "./biometrics";
import type { Session } from "../api";

export type EntryInfo = { accounts: LinkedAccount[]; bio: BiometricSupport };

// Leer metadatos en paralelo. Nunca leer el secreto de un vínculo antes de autenticar.
export async function restoreEntry(
  readSession: () => Promise<Session | null>,
  loadAccounts: () => Promise<LinkedAccount[]>,
  support: () => Promise<BiometricSupport>,
  clear: () => Promise<void>,
) {
  const [session, accounts, bio] = await Promise.all([readSession(), loadAccounts(), support()]);
  if (session && !accounts.some(account => account.subject === session.user.id)) {
    return { session, entry: null, lockedSubject: null };
  }
  if (session) await clear();
  return { session: null, entry: { accounts, bio }, lockedSubject: session?.user.id ?? null };
}
