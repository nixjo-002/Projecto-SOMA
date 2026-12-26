// «Pendiente de enero» (como la app, mobile/src/member/JanuaryCard.tsx): cuando enero trae la
// cuota de diciembre adelantada (docs/cuota-de-diciembre-en-enero.md), el socio paga todo lo de
// enero junto ($40.50 en 2027). La tarjeta del próximo pago solo mostraba lo que vence el 15 de
// enero y escondía la segunda cuota. Misma condición que la vista de la app (mobileMemberView).

import { isAdvanceFee } from './advanceFee';
import { CONCEPTS } from './memberFinance';
import type { MonthCell } from './memberPanel';

export interface JanuaryBlock {
    period: string;
    pending: number;
    lines: Array<{ id: string; label: string; color: string; pending: number }>;
}

export function januaryBlock(months: MonthCell[], today: string): JanuaryBlock | null {
    const january = months[0];
    if (!january || !january.charges.some(isAdvanceFee)) return null;
    if (january.pending <= 0 || today.slice(0, 7) > january.period) return null;
    const lines = january.charges
        .filter((c) => c.liveStatus !== 'paid' && c.totalPending > 0)
        .map((c) => ({ id: c.id, label: c.shownLabel ?? CONCEPTS[c.conceptKey].label, color: CONCEPTS[c.conceptKey].color, pending: c.totalPending }));
    return { period: january.period, pending: january.pending, lines };
}
