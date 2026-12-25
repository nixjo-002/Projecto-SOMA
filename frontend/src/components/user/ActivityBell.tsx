"use client";

import { useEffect, useMemo, useState } from 'react';
import { Bell } from 'lucide-react';
import { lazyComponent } from '@/components/ui/lazyComponent';
import { useCachedResource } from '@/lib/memoryCache';
import { activityFor, parseRead, readKey, type PanelGroup } from '@/lib/memberActivity';
import { useManaged } from '@/lib/memberManaged';

const ActivitySheet = lazyComponent(() => import('./ActivitySheet'));

// Campana de actividad del socio (como la de la app): vencimientos de la semana, atrasos,
// cierre aprobado, comprobantes y solicitudes de préstamo de todos sus grupos. Lo leído se
// recuerda en este navegador. Se dibuja en la barra del celular y en la barra lateral.
const READ_EVENT = 'soma-activity-read';

export const activityKey = (userId: string) => `activity:${userId}`;

export async function fetchActivity(): Promise<PanelGroup[]> {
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

export default function ActivityBell({ userId, variant, collapsed = false }: { userId: string | null; variant: 'bar' | 'sidebar' | 'home'; collapsed?: boolean }) {
    const resource = useCachedResource(userId ? activityKey(userId) : null, fetchActivity);
    // Más las cuentas «A mi cargo» cuyos avisos le llegan (como en la app).
    const managed = useManaged(userId);
    const items = useMemo(() => activityFor([...(resource.data ?? []), ...(managed.data ?? [])]), [resource.data, managed.data]);
    const { keys, remember } = useReadKeys(userId);
    const read = useMemo(() => new Set(keys ?? []), [keys]);
    const unread = keys ? items.filter((i) => !read.has(i.key)) : [];
    const [open, setOpen] = useState(false);
    if (!userId) return null;
    const badge = unread.length > 99 ? '99+' : String(unread.length);
    const label = `Actividad, ${unread.length} sin leer`;

    const button = variant === 'home' ? (
        // Inicio, como en la app: círculo blanco junto al saludo, con el número en dorado.
        <button type="button" aria-label={label} onClick={() => setOpen(true)}
            className="press relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#1E4D2B] shadow-[0_6px_14px_-6px_rgba(16,48,27,0.25)]">
            <Bell className="h-[22px] w-[22px]" aria-hidden="true" />
            {unread.length > 0 && <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#F6F5F0] bg-[#1E4D2B] px-1 text-xs font-black text-white">{badge}</span>}
        </button>
    ) : variant === 'bar' ? (
        <button type="button" aria-label={label} onClick={() => setOpen(true)}
            className="press relative flex h-11 w-11 items-center justify-center rounded-xl text-[#CFE0D2] transition-colors hover:text-white active:bg-white/10">
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unread.length > 0 && <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C9A24A] px-1 text-[11px] font-black text-[#13251A]">{badge}</span>}
        </button>
    ) : (
        <button type="button" aria-label={label} onClick={() => setOpen(true)}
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
                <ActivitySheet
                    items={items}
                    read={read}
                    unreadCount={unread.length}
                    loading={resource.loading && !resource.data}
                    error={resource.data ? null : resource.error ?? null}
                    onRead={remember}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}
