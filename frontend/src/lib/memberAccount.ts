import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useCachedResource } from '@/lib/memoryCache';

/**
 * Cuenta adicional (docs/cuenta-adicional.md): un socio puede tener una cuenta más en el
 * grupo, sin inicio de sesión propio. La ve desde su panel eligiendo «Mi cuenta» o «Cuenta 2».
 * También ve, solo para consultar, a las personas del grupo que tiene «a su cargo» (es su jefe
 * de familia), como en la app.
 * La elección se recuerda por grupo en este navegador; el backend comprueba en cada lectura
 * que la cuenta es de quien tiene la sesión.
 */
export interface ExtraAccount {
    id: string;
    /** «Cuenta 2», o el nombre completo de alguien a su cargo. */
    label: string;
    fullName: string;
    /**
     * «A mi cargo»: una persona del grupo cuyo jefe de familia es el socio. Solo consulta, igual
     * que una cuenta adicional; el backend lo comprueba con `groupReaderId`.
     */
    managed?: boolean;
}

type MemberViewAccounts = {
    extraAccounts?: ExtraAccount[];
    managed?: { id: string; label: string }[];
};

/** Cuentas que puede mirar en el grupo: las adicionales y luego las de su cargo, sin repetir. Puro. */
export function accountChoices(body: MemberViewAccounts | null): ExtraAccount[] {
    const extra = Array.isArray(body?.extraAccounts) ? body.extraAccounts : [];
    const managed = (Array.isArray(body?.managed) ? body.managed : [])
        .filter((a) => !extra.some((e) => e.id === a.id))
        .map((a) => ({ id: a.id, label: a.label, fullName: a.label, managed: true }));
    return [...extra, ...managed];
}

/** Cómo nombrarla en una frase: «tu cuenta 2» o el nombre de quien está a su cargo. Puro. */
export const accountPhrase = (account: ExtraAccount): string => (account.managed ? account.label : `tu ${account.label.toLowerCase()}`);

const KEY = (slug: string) => `soma_cuenta:${slug}`;
const EVENT = 'soma-cuenta';

function read(slug: string | undefined): string | null {
    if (!slug || typeof window === 'undefined') return null;
    try { return window.localStorage.getItem(KEY(slug)); } catch { return null; }
}

function subscribe(callback: () => void) {
    window.addEventListener(EVENT, callback);
    window.addEventListener('storage', callback);
    return () => {
        window.removeEventListener(EVENT, callback);
        window.removeEventListener('storage', callback);
    };
}

/** La cuenta elegida, solo si es una de las suyas (si no, la propia: null). Puro. */
export function selectedAccount(stored: string | null, accounts: ExtraAccount[]): ExtraAccount | null {
    return (stored && accounts.find((a) => a.id === stored)) || null;
}

/** `?cuenta=<id>` para los endpoints «mine» cuando se mira una cuenta adicional. */
export const accountQuery = (account: string | null | undefined): string => (account ? `?cuenta=${encodeURIComponent(account)}` : '');

/** Deja elegida una cuenta antes de abrir el grupo (las tarjetas «A mi cargo» de Mis grupos). */
export function rememberAccount(slug: string, id: string | null) {
    try {
        if (id) window.localStorage.setItem(KEY(slug), id);
        else window.localStorage.removeItem(KEY(slug));
    } catch { /* modo privado: la elección dura lo que la pestaña */ }
    window.dispatchEvent(new Event(EVENT));
}

export function useMemberAccount(slug: string | undefined) {
    const { data } = useCachedResource<ExtraAccount[]>(slug ? `extra-accounts:${slug}` : null, async () => {
        const res = await fetch(`/api/user/groups/${encodeURIComponent(slug ?? '')}/member-view`, { cache: 'no-store' });
        if (!res.ok) return [];
        return accountChoices((await res.json().catch(() => null)) as MemberViewAccounts | null);
    });
    const accounts = data ?? [];
    const stored = useSyncExternalStore(subscribe, () => read(slug), () => null);
    const selected = selectedAccount(stored, accounts);
    const select = useCallback((id: string | null) => {
        if (slug) rememberAccount(slug, id);
    }, [slug]);
    // Un enlace con `?cuenta=<id>` (campana, tarjetas «A mi cargo») deja elegida esa cuenta y se
    // limpia de la dirección; si no es una de las suyas, `selectedAccount` la ignora.
    useEffect(() => {
        if (!slug) return;
        const url = new URL(window.location.href);
        const requested = url.searchParams.get('cuenta');
        if (!requested) return;
        rememberAccount(slug, requested);
        url.searchParams.delete('cuenta');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }, [slug]);
    // Mientras no se sabe qué cuentas tiene, se muestra la propia (nunca datos de otra).
    return { accounts, selected, select, ready: data !== undefined };
}
