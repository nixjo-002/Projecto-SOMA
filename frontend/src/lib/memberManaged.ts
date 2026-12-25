import { useCachedResource } from '@/lib/memoryCache';
import type { HomeCard } from '@/lib/memberHome';

/**
 * «A mi cargo» (como en la app, mobile/src/member/Managed.tsx): las personas
 * de las que el socio es jefe de familia en un grupo, con su tarjeta ya calculada por el gateway
 * (`member/responsibilities`). Ligero a propósito: lo usa la campana, que va en todas las páginas.
 */
export type ManagedGroup = {
    id: string; name: string; slug: string; cycleYear: number; memberCount: number; canManage: boolean;
    card?: HomeCard;
    account: { id: string; label: string };
    notify?: boolean;
    activity?: { id: string; kind: string; at: string }[];
};

export const managedKey = (userId: string) => `responsibilities:${userId}`;

export async function fetchManaged(): Promise<ManagedGroup[]> {
    const res = await fetch('/api/user/responsibilities', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudieron consultar las cuentas a tu cargo.');
    const data: unknown = await res.json();
    return Array.isArray(data) ? data.filter((g): g is ManagedGroup => Boolean(g?.account?.id && g?.slug)) : [];
}

export function useManaged(userId: string | null) {
    return useCachedResource(userId ? managedKey(userId) : null, fetchManaged);
}
