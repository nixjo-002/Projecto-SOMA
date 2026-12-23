// Tablero de comprobantes (docs/tablero-de-comprobantes.md): tipos de la respuesta del backend y
// las cuentas de dibujo (porcentajes de barras, etiquetas). Puro y probado.

export type DashboardOutcome = 'auto' | 'manual' | 'dismissed' | 'pending' | 'unidentified';

export interface ReceiptDashboardData {
    from: string;
    to: string;
    weeks: number;
    totals: Record<DashboardOutcome, number> & { received: number; autoShare: number | null; autoAmount: number; manualAmount: number };
    byWeek: Array<{ start: string } & Record<DashboardOutcome, number>>;
    reasons: Array<{ code: string; label: string; manual: number; pending: number }>;
    timing: { autoMinutes: number | null; manualMinutes: number | null; oldestPendingHours: number | null };
    byGroup: Array<{ groupId: string | null; name: string; received: number; auto: number; manual: number; pending: number }>;
}

/** Series de las barras semanales, en el orden en que se apilan (de abajo hacia arriba). */
export const WEEK_SERIES: Array<{ key: 'auto' | 'manual' | 'waiting' | 'dismissed'; label: string; color: string }> = [
    { key: 'auto', label: 'Se registró solo', color: '#1E4D2B' },
    { key: 'manual', label: 'Registrado a mano', color: '#C9A24A' },
    { key: 'waiting', label: 'Esperando revisión', color: '#C2412D' },
    { key: 'dismissed', label: 'Descartado (repetido o no era pago)', color: '#C9CEC6' },
];

export function weekSegments(week: ReceiptDashboardData['byWeek'][number]): Record<'auto' | 'manual' | 'waiting' | 'dismissed', number> {
    return { auto: week.auto, manual: week.manual, waiting: week.pending + week.unidentified, dismissed: week.dismissed };
}

/** Lo más alto de las semanas, para que todas las barras usen la misma escala (mínimo 1). */
export function weekScale(weeks: ReceiptDashboardData['byWeek']): number {
    return Math.max(1, ...weeks.map((w) => w.auto + w.manual + w.pending + w.unidentified + w.dismissed));
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «18 ene» desde «2027-01-18». */
export function shortDay(day: string): string {
    const [, m, d] = day.split('-').map(Number);
    return `${d} ${MONTHS[m - 1]}`;
}

/** Minutos u horas en palabras: «3 min», «4 h», «2 días». */
export function durationWords(minutes: number | null): string {
    if (minutes === null) return '—';
    if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
    const hours = minutes / 60;
    if (hours < 48) return `${Math.round(hours)} h`;
    return `${Math.round(hours / 24)} días`;
}

export function percent(part: number, total: number): number {
    return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** Un comprobante de un motivo del tablero (backend `buildReasonCases`). */
export interface ReasonCase {
    intakeId: string;
    receivedAt: string;
    outcome: 'manual' | 'pending' | 'unidentified';
    amount: number | null;
    memberName: string | null;
    userId: string | null;
    groupName: string | null;
    groupSlug: string | null;
}

/**
 * A dónde lleva un comprobante que sigue esperando: el panel de pago del socio con ese
 * comprobante ya cargado (Caja, `?pay=&intake=`), o Revisar comprobantes si no se sabe de quién es.
 */
export function caseLink(c: ReasonCase): { href: string; label: string } | null {
    if (c.outcome === 'manual') return null;
    if (c.outcome === 'pending' && c.userId && c.groupSlug) {
        return {
            href: `/admin/groups/${encodeURIComponent(c.groupSlug)}?tab=pagos&pay=${encodeURIComponent(c.userId)}&intake=${encodeURIComponent(c.intakeId)}`,
            label: 'Registrar pago',
        };
    }
    return { href: '/admin/receipt-review', label: 'Ver en Revisar comprobantes' };
}

const RECEIVED = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

/** «18 ene, 10:05» en hora de Ecuador. */
export function receivedWords(iso: string): string {
    const parts = Object.fromEntries(RECEIVED.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
    return `${parts.day} ${String(parts.month).replace('.', '')}, ${parts.hour}:${parts.minute}`;
}
