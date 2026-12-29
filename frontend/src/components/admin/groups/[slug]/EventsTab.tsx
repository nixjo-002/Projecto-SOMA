'use client';

import React, { useEffect, useState } from 'react';
import { Activity, ArrowLeft, Calendar, CheckCircle2, AlertTriangle, ShieldAlert, Trash2, Wallet } from 'lucide-react';

interface GroupEvent {
    id: string;
    type: 'payment_full' | 'payment_partial' | 'receipt_processing_failed' | 'receipt_escalated' | 'admin_alert' | 'voucher_deleted';
    occurredAt: string;
    title: string;
    subtitle: string;
    amount?: number;
}

interface EventsTabProps {
    groupId?: string;
    selectedMonthDate: Date;
    navigateMonth: (direction: 'prev' | 'next') => void;
    refreshTrigger?: number;
}

// Íconos/colores por tipo -- puramente visual, ver backend/src/events/events.service.ts
// para de dónde sale cada tipo (unión de vouchers/notification_logs/voucher_deletions,
// de solo lectura, no toca la lógica de multas/vencimientos en absoluto).
const EVENT_STYLES: Record<GroupEvent['type'], { icon: typeof Wallet; bg: string; text: string; border: string }> = {
    payment_full: { icon: CheckCircle2, bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-100' },
    payment_partial: { icon: Wallet, bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-100' },
    receipt_processing_failed: { icon: AlertTriangle, bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-100' },
    receipt_escalated: { icon: AlertTriangle, bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-100' },
    admin_alert: { icon: ShieldAlert, bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-100' },
    voucher_deleted: { icon: Trash2, bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-200' },
};

export default function EventsTab({ groupId, selectedMonthDate, navigateMonth, refreshTrigger }: EventsTabProps) {
    const period = `${selectedMonthDate.getFullYear()}-${String(selectedMonthDate.getMonth() + 1).padStart(2, '0')}`;

    return (
        // El título «Eventos» lo pone el modal (EventsModal); aquí iba repetido.
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                    <button
                        onClick={() => navigateMonth('prev')}
                        disabled={selectedMonthDate.getMonth() === 0}
                        aria-label="Mes anterior"
                        className="flex h-11 w-11 items-center justify-center hover:bg-white hover:shadow-sm rounded-xl transition-all text-slate-500 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h3 className="text-lg font-bold text-slate-800 gap-2 flex items-center normal-case">
                        <Calendar className="w-5 h-5 text-emerald-600" />
                        {selectedMonthDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
                    </h3>
                    <button
                        onClick={() => navigateMonth('next')}
                        disabled={selectedMonthDate.getMonth() === 11}
                        aria-label="Mes siguiente"
                        className="flex h-11 w-11 items-center justify-center hover:bg-white hover:shadow-sm rounded-xl transition-all text-slate-500 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        <ArrowLeft className="w-5 h-5 rotate-180" />
                    </button>
                </div>

                {groupId && <EventList key={JSON.stringify([groupId, period, refreshTrigger])} groupId={groupId} period={period} />}
            </div>
        </div>
    );
}


function EventList({ groupId, period }: { groupId: string; period: string }) {
    const [events, setEvents] = useState<GroupEvent[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        fetch(`/api/admin/events/group/${groupId}?period=${period}`, { cache: 'no-store', signal })
            .then(async response => {
                if (!response.ok) throw new Error('No se pudo consultar el historial');
                const data = await response.json();
                if (!Array.isArray(data)) throw new Error('Respuesta inesperada');
                if (!signal.aborted) setEvents(data);
            })
            .catch(() => { if (!signal.aborted) setFailed(true); });
        return () => controller.abort();
    }, [groupId, period, attempt]);

    if (failed) return (
        <div role="alert" className="p-5 text-center text-sm text-slate-700">
            <p>No se pudieron cargar los eventos de este mes.</p>
            <button type="button" className="min-h-12 px-4 font-bold text-[#1E4D2B]"
                onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Reintentar</button>
        </div>
    );

    const formatTime = (iso: string) => {
        const date = new Date(iso);
        if (isNaN(date.getTime())) return '';
        return date.toLocaleString('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    };

    return (
        <div className="divide-y divide-slate-50">
            {events === null ? (
                <div className="py-16 text-center text-slate-400 font-medium">Cargando eventos...</div>
            ) : events.length === 0 ? (
                <div className="py-9 text-center flex flex-col items-center text-slate-600">
                    <Activity className="w-9 h-9 mb-3 text-[#1E4D2B]" />
                    <p className="text-base font-bold">Sin movimientos en estas fechas</p>
                    <p className="mt-2 px-4 text-sm">Un anticipo aparece en la fecha del comprobante, aunque cubra otro mes.</p>
                </div>
            ) : (
                events.map((event) => {
                    const style = EVENT_STYLES[event.type] || EVENT_STYLES.voucher_deleted;
                    const Icon = style.icon;
                    return (
                        <div key={event.id} className="p-5 flex items-start gap-4 hover:bg-slate-50/60 transition-all">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${style.bg} ${style.text} ${style.border}`}>
                                <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-3">
                                    <p className="font-bold text-slate-800 text-sm">{event.title}</p>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
                                        {formatTime(event.occurredAt)}
                                    </span>
                                </div>
                                <p className="text-sm text-slate-500 mt-1">{event.subtitle}</p>
                            </div>
                        </div>
                    );
                })
            )}
        </div>
    );
}
