'use client';

import React from 'react';
import { X, Activity } from 'lucide-react';
import EventsTab from './EventsTab';

interface EventsModalProps {
    isOpen: boolean;
    onHistory?: () => void;
    onClose: () => void;
    groupId: string;
    selectedMonthDate: Date;
    navigateMonth: (direction: 'prev' | 'next') => void;
    // Mismo voucherRefreshTrigger de PagosTab -- este modal queda montado (oculto) en
    // vez de destruirse al cerrar, así que sin esto el feed quedaba mostrando datos
    // viejos tras un pago/borrado/descarte hecho mientras estaba cerrado, hasta
    // cambiar de mes o recargar la página.
    refreshTrigger?: number;
}

export default function EventsModal({ isOpen, onClose, groupId, selectedMonthDate, navigateMonth, refreshTrigger, onHistory }: EventsModalProps) {
    if (!isOpen) return null;

    return (
        <div className="soma-sheet fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-slate-100 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
                            <Activity className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">Eventos</h2>
                            <p className="text-sm text-slate-500 font-medium">Por fecha del comprobante y de las alertas</p>
                        </div>
                    </div>
                    <button onClick={onClose} aria-label="Cerrar" className="shrink-0 w-11 h-11 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                    <EventsTab groupId={groupId} selectedMonthDate={selectedMonthDate} navigateMonth={navigateMonth} refreshTrigger={refreshTrigger} />
                    {onHistory && <button type="button" onClick={onHistory} className="mt-3 min-h-12 w-full rounded-xl bg-[#E7F2E9] px-4 py-3 text-sm font-bold text-[#1E4D2B]">Ver pagos de otras fechas y anticipos</button>}
                </div>
            </div>
        </div>
    );
}
