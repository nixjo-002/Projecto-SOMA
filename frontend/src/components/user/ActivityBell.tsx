"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, CalendarClock, ChevronRight, HandCoins, ReceiptText, Users } from 'lucide-react';
import { Sheet } from '@/components/user/panel/ui';
import { useCachedResource } from '@/lib/memoryCache';
import { activityFor, parseRead, readKey, type Activity, type PanelGroup } from '@/lib/memberActivity';

// Campana de actividad del socio (como la de la app): vencimientos de la semana, atrasos,
// cierre aprobado, comprobantes y solicitudes de préstamo de todos sus grupos. Lo leído se
// recuerda en este navegador. Se dibuja en la barra del celular y en la barra lateral.
const READ_EVENT = 'soma-activity-read';

async function fetchActivity(): Promise<PanelGroup[]> {
    const res = await fetch('/api/user/activity', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo consultar la actividad.');
    const data = await res.json();
    return Array.isArray(data) ? data : [];
}

function useReadKeys(userId: string | null) {
    const [keys, setKeys] = useState<string[] | null>(null);
    useEffect(() => {
        if (!userId) return;
        const load = () => { try { setKeys(parseRead(localStorage.getItem(readKey(userId)))); } catch { setKeys([]); } };
        load();
        window.addEventListener(READ_EVENT, load);
        window.addEventListener('storage', load);
        return () => { window.removeEventListener(READ_EVENT, load); window.removeEventListener('storage', load); };
    }, [userId]);
    const remember = (more: string[]) => {
        if (!userId) return;
        const next = Array.from(new Set([...more, ...(keys ?? [])])).slice(0, 300);
        setKeys(next);
        try { localStorage.setItem(readKey(userId), JSON.stringify(next)); } catch { /* sin espacio: solo en memoria */ }
        window.dispatchEvent(new Event(READ_EVENT));
    };
    return { keys, remember };
}

const ICONS = { pay: CalendarClock, receipt: ReceiptText, loan: HandCoins, group: Users } as const;

export default function ActivityBell({ userId, variant, collapsed = false }: { userId: string | null; variant: 'bar' | 'sidebar'; collapsed?: boolean }) {
    const resource = useCachedResource(userId ? `activity:${userId}` : null, fetchActivity);
    const items = useMemo(() => activityFor(resource.data ?? []), [resource.data]);
    const { keys, remember } = useReadKeys(userId);
    const read = useMemo(() => new Set(keys ?? []), [keys]);
    const unread = keys ? items.filter((i) => !read.has(i.key)) : [];
    const [open, setOpen] = useState(false);
    const [onlyNew, setOnlyNew] = useState(false);
    const [limit, setLimit] = useState(12);
    if (!userId) return null;
    const rows = onlyNew ? unread : items;
    const badge = unread.length > 99 ? '99+' : String(unread.length);
    const label = `Actividad, ${unread.length} sin leer`;

    const button = variant === 'bar' ? (
        <button type="button" aria-label={label} onClick={() => { setOpen(true); setOnlyNew(false); setLimit(12); }}
            className="press relative flex h-11 w-11 items-center justify-center rounded-xl text-[#CFE0D2] transition-colors hover:text-white active:bg-white/10">
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unread.length > 0 && <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C9A24A] px-1 text-[11px] font-black text-[#13251A]">{badge}</span>}
        </button>
    ) : (
        <button type="button" aria-label={label} onClick={() => { setOpen(true); setOnlyNew(false); setLimit(12); }}
            className={`relative flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-emerald-100/80 transition-all hover:bg-white/5 hover:text-white ${collapsed ? 'justify-center px-0' : ''}`}>
            <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="flex-1 text-left text-sm font-bold">Actividad</span>}
            {unread.length > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C9A24A] px-1.5 text-[11px] font-black text-[#13251A] ${collapsed ? 'absolute right-2 top-1.5' : ''}`}>{badge}</span>}
        </button>
    );

    return (
        <>
            {button}
            {open && (
                <Sheet title="Actividad" onClose={() => setOpen(false)}>
                    <p className="-mt-1 mb-3 text-sm text-[#4B5A50]">Avisos de tus grupos.</p>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        {[{ on: false, label: 'Todos' }, { on: true, label: `Sin leer · ${unread.length}` }].map((chip) => (
                            <button key={chip.label} type="button" aria-pressed={onlyNew === chip.on} onClick={() => { setOnlyNew(chip.on); setLimit(12); }}
                                className={`press min-h-11 rounded-full px-4 text-sm font-bold ${onlyNew === chip.on ? 'bg-[#1E4D2B] text-white' : 'bg-[#EFEDE6] text-[#13251A]'}`}>
                                {chip.label}
                            </button>
                        ))}
                        {unread.length > 0 && (
                            <button type="button" onClick={() => remember(items.map((i) => i.key))} className="press ml-auto min-h-11 rounded-full px-3 text-sm font-bold text-[#1E4D2B] hover:bg-[#EFEDE6]">
                                Marcar todos como leídos
                            </button>
                        )}
                    </div>
                    {resource.error && !resource.data && <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{resource.error}</p>}
                    {resource.loading && !resource.data && <p className="text-sm text-[#4B5A50]">Consultando tu actividad…</p>}
                    {resource.data && !rows.length && (
                        <div className="rounded-2xl bg-[#F6F5F0] p-4">
                            <p className="font-display text-base font-extrabold text-[#13251A]">{onlyNew ? 'Estás al día' : 'Sin avisos recientes'}</p>
                            <p className="mt-1 text-sm text-[#4B5A50]">Aquí verás vencimientos, comprobantes y solicitudes de préstamo.</p>
                        </div>
                    )}
                    <ul className="space-y-2">
                        {rows.slice(0, limit).map((item, i) => (
                            <li key={item.key}>
                                {(i === 0 || rows[i - 1].priority !== item.priority) && (
                                    <p className="mb-2 mt-3 px-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#4B5A50]">{item.priority ? 'Pagos por atender' : 'Novedades'}</p>
                                )}
                                <ActivityRow item={item} unread={!read.has(item.key)} onOpen={() => { remember([item.key]); setOpen(false); }} />
                            </li>
                        ))}
                    </ul>
                    {rows.length > limit && (
                        <button type="button" onClick={() => setLimit(limit + 12)} className="press mt-3 min-h-11 w-full rounded-2xl bg-[#EFEDE6] text-sm font-bold text-[#13251A]">Ver más</button>
                    )}
                </Sheet>
            )}
        </>
    );
}

function ActivityRow({ item, unread, onOpen }: { item: Activity; unread: boolean; onOpen: () => void }) {
    const Icon = ICONS[item.kind];
    return (
        <Link href={item.href} onClick={onOpen} aria-label={[unread ? 'Sin leer' : 'Leído', item.title, item.groupName, item.detail].join(', ')}
            className="press flex min-h-16 items-center gap-3 rounded-2xl border border-[#EFEDE6] bg-white p-3 transition hover:bg-[#F6F5F0]">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${item.priority ? 'bg-[#F5ECD3]' : 'bg-[#E4F1E9]'} text-[#1E4D2B]`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
                <span className={`block text-sm text-[#13251A] ${unread ? 'font-extrabold' : 'font-medium'}`}>{item.title}</span>
                <span className="block text-sm text-[#4B5A50]">{item.groupName}</span>
                <span className="block text-xs text-[#6B776F]">{item.detail}</span>
            </span>
            {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#1E4D2B]" aria-hidden="true" />}
            <ChevronRight className="h-4 w-4 shrink-0 text-[#6B776F]" aria-hidden="true" />
        </Link>
    );
}
