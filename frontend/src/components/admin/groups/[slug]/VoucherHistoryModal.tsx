'use client';

import React from 'react';
import ConceptModalShell from './annual/ConceptModalShell';
import { FileText } from 'lucide-react';
import VoucherHistory from './VoucherHistory';

interface VoucherHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    groupId: string;
    refreshTrigger: number;
    onVoucherDeleted?: () => void;
}

export default function VoucherHistoryModal({ isOpen, onClose, groupId, refreshTrigger, onVoucherDeleted }: VoucherHistoryModalProps) {
    return (
        <ConceptModalShell isOpen={isOpen} onClose={onClose} title="Historial de pagos"
            subtitle="Fecha del pago y cargos cubiertos" icon={<FileText className="h-5 w-5" />}>
            <VoucherHistory groupId={groupId} refreshTrigger={refreshTrigger} onVoucherDeleted={onVoucherDeleted} />
        </ConceptModalShell>
    );
}
