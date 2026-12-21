import { useCachedResource } from '@/lib/memoryCache';
import type { MemberClosing } from '@/lib/memberClosing';

// Cierre estimado del socio (grupos con bolsas de capital). El backend lo identifica por el
// JWT; si falla o no aplica, la tarjeta simplemente no aparece.
export function useMemberClosing(groupId: string | null | undefined) {
    const { data } = useCachedResource<MemberClosing | null>(groupId ? `closing:${groupId}` : null, async () => {
        const res = await fetch(`/api/user/groups/${groupId}/closing`, { cache: 'no-store' });
        return res.ok ? ((await res.json()) as MemberClosing) : null;
    });
    return data?.available ? data : null;
}
