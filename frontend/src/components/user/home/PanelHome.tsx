"use client";

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, ShieldCheck } from 'lucide-react';
import { BigMoney } from '@/components/user/panel/ui';
import { homeSummary, recentGroupKey, summaryPose, type HomeGroup } from '@/lib/memberHome';
import { SomaMascot } from '@/components/ui/SomaMascot';
import { useCachedResource } from '@/lib/memoryCache';
import { activityKey, fetchActivity } from '@/components/user/ActivityBell';

// Piezas del Inicio y de «Mis grupos», dibujadas como en la app (mobile/src/member/
// GroupSummary.tsx y PanelScreen.tsx): la tarjeta verde del grupo destacado con su línea de
// pago, y las filas blancas de cada grupo con su estado.

const MONEY = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n: number) => `${n < 0 ? '-' : ''}$${MONEY.format(Math.abs(Number(n) || 0))}`;

const SHADOW = 'shadow-[0_6px_14px_-4px_rgba(16,48,27,0.12)]';
const RED = 'text-[#B42318]';

export function Eyebrow({ children }: { children: React.ReactNode }) {
    return <h2 className="px-1 pt-1 text-xs font-extrabold uppercase tracking-[0.13em] text-[#4B5A50]">{children}</h2>;
}

/** El grupo que más importa hoy: verde arriba (ahorro o cierre) y su pago abajo. */
export function GroupSummary({ group, onOpen }: { group: HomeGroup; onOpen: () => void }) {
    const path = `/groups/${group.slug}`;
    const card = group.card;
    const line = card && homeSummary(card);
    const closeout = card?.closeout;
    const pose = card ? summaryPose(card) : null;
    return (
        <section className={`overflow-hidden rounded-[26px] bg-white ${SHADOW}`}>
            <Link href={path} onClick={onOpen} className="press block bg-[#1E4D2B] p-5 text-white">
                <span className="flex items-center gap-2">
                    <span className="flex-1 text-[13px] font-extrabold tracking-[0.12em] text-[#E9D9AE]">CICLO {group.cycleYear}</span>
                    <ArrowRight className="h-[21px] w-[21px]" aria-hidden="true" />
                </span>
                <span className="mt-1.5 block font-display text-[26px] font-extrabold leading-tight">{group.name}</span>
                {card ? (
                    <>
                        <span className="flex items-end gap-3">
                            <span className="min-w-0 flex-1">
                                <span className="mt-1.5 block text-[15px] text-white/85">{closeout ? 'Por recibir del cierre' : 'Tu ahorro acumulado'}</span>
                                <BigMoney value={closeout ? closeout.remaining : card.savings.saved} className="mt-1 block text-[38px]" />
                            </span>
                            {pose && <SomaMascot pose={pose} size={76} className="-mb-1" />}
                        </span>
                        {closeout ? (
                            <span className="mt-1.5 block text-[15px] text-white/85">Entregado {money(closeout.paid)} de {money(closeout.entitlement)}</span>
                        ) : card.savings.target > 0 ? (
                            <>
                                <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/20">
                                    <span className="grow-in block h-full rounded-full bg-[#C9A24A]" style={{ width: `${Math.max(0, Math.min(100, card.savings.pct))}%` }} />
                                </span>
                                <span className="mt-2 block text-[15px] text-white/85">Meta del ciclo · {money(card.savings.target)}</span>
                            </>
                        ) : null}
                    </>
                ) : <span className="mt-1.5 block text-[15px] text-white/85">Resumen no disponible · Abrir grupo</span>}
            </Link>
            {line && (
                <Link href={`${path}/pagos`} onClick={onOpen} className="press flex min-h-[3.25rem] items-center gap-3 px-5 py-4">
                    {line.overdue
                        ? <AlertCircle className={`h-6 w-6 shrink-0 fill-[#B42318] text-white`} aria-hidden="true" />
                        : line.amount === null
                            ? <CheckCircle2 className="h-6 w-6 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                            : <CalendarDays className="h-6 w-6 shrink-0 text-[#1E4D2B]" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                        <span className={`block text-base font-semibold ${line.overdue ? RED : 'text-[#13251A]'}`}>{line.label}</span>
                        {line.amount !== null && <span className={`block font-display text-[22px] font-extrabold leading-tight ${line.overdue ? RED : 'text-[#13251A]'}`}>{money(line.amount)}</span>}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#4B5A50]" aria-hidden="true" />
                </Link>
            )}
        </section>
    );
}

/** Fila de un grupo: ciclo, nombre y su estado (atraso en rojo, próximo pago o préstamo). */
export function GroupRow({ group, mode = 'group', onOpen, flat = false }: { group: HomeGroup; mode?: 'group' | 'payment' | 'loan'; onOpen?: () => void; flat?: boolean }) {
    const line = group.card && homeSummary(group.card);
    const loan = mode === 'loan';
    const detail = loan ? 'Ver cuotas del préstamo'
        : line ? line.label + (line.amount === null ? '' : ` · ${money(line.amount)}`)
            : 'Consultar grupo';
    const base = `/groups/${group.slug}`;
    const href = loan ? `${base}/prestamo` : mode === 'payment' ? `${base}/pagos` : base;
    return (
        <Link href={href} onClick={onOpen} className={`press flex items-center gap-2.5 rounded-[18px] bg-white p-4 ${flat ? '' : SHADOW}`}>
            <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-[#4B5A50]">Ciclo {group.cycleYear}</span>
                <span className="mt-1 block text-base font-semibold text-[#13251A]">{group.name}</span>
                <span className={`mt-1 block text-[15px] leading-snug ${!loan && line?.overdue ? RED : 'text-[#4B5A50]'}`}>{detail}</span>
            </span>
            <ChevronRight className="h-[21px] w-[21px] shrink-0 text-[#1E4D2B]" aria-hidden="true" />
        </Link>
    );
}

/** En «Mis grupos»: la fila y, si lo administra, la franja dorada «Administrar grupo». */
export function GroupCard({ group, onOpen }: { group: HomeGroup; onOpen?: () => void }) {
    return (
        <div className={`overflow-hidden rounded-[18px] bg-white ${SHADOW}`}>
            <GroupRow group={group} onOpen={onOpen} flat />
            {group.canManage && (
                <Link href={`/admin/groups/${group.slug}`} className="press flex min-h-[3.25rem] items-center gap-2.5 bg-[#F5ECD3] px-4 py-2.5 text-[#1E4D2B]">
                    <ShieldCheck className="h-[21px] w-[21px] shrink-0" aria-hidden="true" />
                    <span className="flex-1 text-base font-semibold">Administrar grupo</span>
                    <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                </Link>
            )}
        </div>
    );
}

/**
 * Los grupos del socio con su tarjeta ya calculada: la misma respuesta que usa la campana
 * (`/api/user/activity` → `member/panel` del gateway), así se pide una sola vez.
 */
export function useHomeGroups(userId: string | null) {
    const resource = useCachedResource(userId ? activityKey(userId) : null, fetchActivity, { persist: true });
    const groups = useMemo(() => (resource.data ?? []) as unknown as HomeGroup[], [resource.data]);
    const [recent, setRecentState] = useState<string | null>(() => {
        if (!userId) return null;
        try { return localStorage.getItem(recentGroupKey(userId)); } catch { return null; }
    });
    const setRecent = (slug: string) => {
        setRecentState(slug);
        if (!userId) return;
        try { localStorage.setItem(recentGroupKey(userId), slug); } catch { /* sin espacio */ }
    };
    return { ...resource, groups, recent, setRecent };
}
