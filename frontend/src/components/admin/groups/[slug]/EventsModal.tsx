'use client';

import React from 'react';
import ConceptModalShell from './annual/ConceptModalShell';
import { Activity } from 'lucide-react';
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
    return (
        <ConceptModalShell isOpen={isOpen} onClose={onClose} title="Eventos y alertas"
            subtitle="Por fecha del comprobante y de las alertas" icon={<Activity className="h-5 w-5" />}>
            <EventsTab groupId={groupId} selectedMonthDate={selectedMonthDate} navigateMonth={navigateMonth} refreshTrigger={refreshTrigger} />
            {onHistory && <button type="button" onClick={onHistory} className="mt-3 min-h-12 w-full rounded-xl bg-[#E7F2E9] px-4 py-3 text-sm font-bold text-[#1E4D2B]">Ver pagos de otras fechas y anticipos</button>}
        </ConceptModalShell>
    );
}
