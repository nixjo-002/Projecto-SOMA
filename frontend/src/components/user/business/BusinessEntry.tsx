"use client";

import Link from 'next/link';
import { ArrowRight, ChevronRight, Store } from 'lucide-react';
import { Card, Eyebrow, Hero } from '@/components/user/panel/ui';
import { useStoredUser } from '@/components/user/profile/MemberAvatar';
import { useCachedResource } from '@/lib/memoryCache';
import { businessSummaryKey, fetchBusinessSummary } from '@/lib/memberSummary';
import { BUSINESS_PATH } from '@/components/user/memberNav';

/**
 * Acceso a «Mi negocio», como mobile/src/business/BusinessEntry.tsx: en Perfil siempre; en
 * Inicio solo si ya creó su negocio (con su nombre), y en grande si no tiene grupos.
 */
export function BusinessEntry({ home = false, expanded = false }: { home?: boolean; expanded?: boolean }) {
    const user = useStoredUser();
    const summary = useCachedResource(home && user?.id ? businessSummaryKey(user.id) : null, fetchBusinessSummary, { persist: true });
    const shop = summary.data?.shop ?? null;
    if (home && !shop) return null;
    if (home && expanded && shop) {
        return (
            <Link href={BUSINESS_PATH} className="press block">
                <Hero>
                    <Store className="h-7 w-7 text-[#E9D9AE]" aria-hidden="true" />
                    <p className="mt-2 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#E9D9AE]">Mi negocio</p>
                    <p className="font-display text-2xl font-extrabold text-white">{shop.name}</p>
                    <span className="mt-2 flex items-center gap-2 text-[15px] text-[#F6F5F0]"><span className="flex-1">Abrir panel</span><ArrowRight className="h-6 w-6" aria-hidden="true" /></span>
                </Hero>
            </Link>
        );
    }
    return (
        <Card className="!p-0">
            <Link href={BUSINESS_PATH} className="press flex min-h-[72px] items-center gap-3 px-4 py-3 sm:px-6">
                <Store className="h-6 w-6 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    {home && <Eyebrow>Mi negocio</Eyebrow>}
                    <span className="block text-[15px] font-bold text-[#13251A]">{home ? shop?.name : 'Mi negocio'}</span>
                    <span className="block text-sm text-[#4B5A50]">{home ? 'Ventas, pedidos y cobros' : 'Clientes, pedidos, recetas y productos'}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#4B5A50]" aria-hidden="true" />
            </Link>
        </Card>
    );
}
