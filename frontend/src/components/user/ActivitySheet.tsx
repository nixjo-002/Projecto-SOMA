"use client";

import { useState } from 'react';
import Link from 'next/link';
import { CalendarClock, ChevronRight, HandCoins, ReceiptText, Users } from 'lucide-react';
import { Sheet } from '@/components/user/panel/ui';
import type { Activity } from '@/lib/memberActivity';
import { SomaMascot } from '@/components/ui/SomaMascot';

// Lista de la campana. Se descarga recién al abrirla (ActivityBell la carga a pedido), así la
// barra de cada página del socio solo lleva el botón y el contador.
const ICONS = { pay: CalendarClock, receipt: ReceiptText, loan: HandCoins, group: Users } as const;

export default function ActivitySheet({ items, read, unreadCount, loading, error, onRead, onClose }: {
    items: Activity[];
    read: Set<string>;
    unreadCount: number;
    loading: boolean;
    error: string | null;
    onRead: (keys: string[]) => void;
    onClose: () => void;
}) {
    const [onlyNew, setOnlyNew] = useState(false);
    const [limit, setLimit] = useState(12);
    const rows = onlyNew ? items.filter((i) => !read.has(i.key)) : items;
    return (
        <Sheet title="Actividad" onClose={onClose}>
            <p className="-mt-1 mb-3 text-sm text-[#4B5A50]">Avisos de tus grupos.</p>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                {[{ on: false, label: 'Todos' }, { on: true, label: `Sin leer · ${unreadCount}` }].map((chip) => (
                    <button key={chip.label} type="button" aria-pressed={onlyNew === chip.on} onClick={() => { setOnlyNew(chip.on); setLimit(12); }}
                        className={`press min-h-11 rounded-full px-4 text-sm font-bold ${onlyNew === chip.on ? 'bg-[#1E4D2B] text-white' : 'bg-[#EFEDE6] text-[#13251A]'}`}>
                        {chip.label}
                    </button>
                ))}
                {unreadCount > 0 && (
                    <button type="button" onClick={() => onRead(items.map((i) => i.key))} className="press ml-auto min-h-11 rounded-full px-3 text-sm font-bold text-[#1E4D2B] hover:bg-[#EFEDE6]">
                        Marcar todos como leídos
                    </button>
                )}
            </div>
            {error && <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</p>}
            {loading && <p className="text-sm text-[#4B5A50]">Consultando tu actividad…</p>}
            {!loading && !error && !rows.length && (
                <div className="rounded-2xl bg-[#F6F5F0] p-4 text-center">
                    <SomaMascot pose="coffee" size={104} className="mx-auto mb-1" />
                    <p className="font-display text-base font-extrabold text-[#13251A]">{onlyNew ? 'Sin avisos por leer' : 'Sin avisos recientes'}</p>
                    <p className="mt-1 text-sm text-[#4B5A50]">Aquí verás vencimientos, comprobantes y solicitudes de préstamo.</p>
                </div>
            )}
            <ul className="space-y-2">
                {rows.slice(0, limit).map((item, i) => (
                    <li key={item.key}>
                        {(i === 0 || rows[i - 1].priority !== item.priority) && (
                            <p className="mb-2 mt-3 px-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#4B5A50]">{item.priority ? 'Pagos por atender' : 'Novedades'}</p>
                        )}
                        <ActivityRow item={item} unread={!read.has(item.key)} onOpen={() => { onRead([item.key]); onClose(); }} />
                    </li>
                ))}
            </ul>
            {rows.length > limit && (
                <button type="button" onClick={() => setLimit(limit + 12)} className="press mt-3 min-h-11 w-full rounded-2xl bg-[#EFEDE6] text-sm font-bold text-[#13251A]">Ver más</button>
            )}
        </Sheet>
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
