/**
 * Tablero de comprobantes (docs/tablero-de-comprobantes.md): qué pasó con los comprobantes de
 * WhatsApp en las últimas semanas. Puro: recibe una fila por comprobante y devuelve totales,
 * semanas, motivos de revisión, tiempos y grupos. No escribe nada.
 */
import { fromCents, toCents } from '../common/money';

export interface DashboardIntakeRow {
    received_at: Date | string;
    voucher_id: string | null;
    voucher_source: string | null;
    voucher_created_at: Date | string | null;
    voucher_amount: number | string | null;
    dismissed_at: Date | string | null;
    dismissed_by: string | null;
    phone_match_count: number | string | null;
    group_id: string | null;
    group_name: string | null;
    diagnosis_category: string | null;
    diagnosis_code: string | null;
    diagnosis_summary: string | null;
    /** Solo para la lista de un motivo (`buildReasonCases`). */
    intake_id?: string;
    matched_user_id?: string | null;
    member_name?: string | null;
    group_slug?: string | null;
    parsed_amount?: number | string | null;
}

/** Un comprobante de un motivo: lo que se ve al tocar ese motivo en el tablero. */
export interface ReasonCase {
    intakeId: string;
    receivedAt: string;
    outcome: 'manual' | 'pending' | 'unidentified';
    /** Lo registrado si ya se registró; si no, lo que leyó el OCR. */
    amount: number | null;
    memberName: string | null;
    userId: string | null;
    groupName: string | null;
    groupSlug: string | null;
}

export type DashboardOutcome = 'auto' | 'manual' | 'dismissed' | 'pending' | 'unidentified';

export interface ReceiptDashboard {
    from: string;
    to: string;
    weeks: number;
    totals: Record<DashboardOutcome, number> & {
        received: number;
        /** Registrados solos sobre todos los registrados (null sin registrados). */
        autoShare: number | null;
        autoAmount: number;
        manualAmount: number;
    };
    byWeek: Array<{ start: string } & Record<DashboardOutcome, number>>;
    /** Por qué no se registraron solos: los registrados a mano y los que siguen esperando. */
    reasons: Array<{ code: string; label: string; manual: number; pending: number }>;
    timing: {
        /** Mediana, en minutos, de recibido a registrado. */
        autoMinutes: number | null;
        manualMinutes: number | null;
        /** El que lleva más tiempo esperando, en horas. */
        oldestPendingHours: number | null;
    };
    byGroup: Array<{ groupId: string | null; name: string; received: number; auto: number; manual: number; pending: number }>;
}

const EC_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
const ecDay = (d: Date): string => EC_DAY.format(d);

/** Lunes (Ecuador) de la semana de `d`, como «aaaa-mm-dd». */
export function weekStart(d: Date): string {
    const day = ecDay(d);
    const utc = new Date(`${day}T12:00:00Z`);
    const shift = (utc.getUTCDay() + 6) % 7;
    utc.setUTCDate(utc.getUTCDate() - shift);
    return utc.toISOString().slice(0, 10);
}

export function outcomeOf(row: DashboardIntakeRow): DashboardOutcome {
    if (row.voucher_id) return row.voucher_source === 'auto_applied' ? 'auto' : 'manual';
    if (row.dismissed_at) return 'dismissed';
    if (row.diagnosis_category === 'not_incoming' || row.diagnosis_category === 'not_a_receipt') return 'dismissed';
    return Number(row.phone_match_count) === 1 ? 'pending' : 'unidentified';
}

const LEGACY_LABEL = 'Sin motivo guardado (comprobantes antiguos)';
const UNIDENTIFIED_LABEL = 'Número sin socio identificado';

/** Por qué no se registró solo (null si se registró solo o se descartó). */
export function reasonOf(row: DashboardIntakeRow, outcome: DashboardOutcome = outcomeOf(row)): { code: string; label: string } | null {
    if (outcome !== 'manual' && outcome !== 'pending' && outcome !== 'unidentified') return null;
    if (outcome === 'unidentified') return { code: 'phone_not_matched', label: UNIDENTIFIED_LABEL };
    if (!row.diagnosis_code) return { code: 'legacy', label: LEGACY_LABEL };
    return { code: row.diagnosis_code, label: row.diagnosis_summary || row.diagnosis_code };
}

function median(values: number[]): number | null {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Los lunes de las `weeks` semanas que muestra el tablero, la última es la de `now`. */
function weekKeysFor(weeks: number, now: Date): string[] {
    const firstWeek = new Date(`${weekStart(now)}T12:00:00Z`);
    firstWeek.setUTCDate(firstWeek.getUTCDate() - 7 * (weeks - 1));
    return Array.from({ length: weeks }, (_, i) => {
        const d = new Date(firstWeek);
        d.setUTCDate(d.getUTCDate() + 7 * i);
        return d.toISOString().slice(0, 10);
    });
}

/**
 * Los comprobantes de un motivo del tablero, con las mismas semanas y la misma clasificación:
 * primero los que siguen esperando (el más viejo arriba), después los registrados a mano.
 */
export function buildReasonCases(rows: DashboardIntakeRow[], code: string, weeks: number, now: Date): ReasonCase[] {
    const inWindow = new Set(weekKeysFor(weeks, now));
    const cases: ReasonCase[] = [];
    for (const row of rows) {
        const received = new Date(row.received_at);
        if (!inWindow.has(weekStart(received)) || !row.intake_id) continue;
        const outcome = outcomeOf(row);
        if (reasonOf(row, outcome)?.code !== code) continue;
        const amount = outcome === 'manual' ? row.voucher_amount : row.parsed_amount;
        cases.push({
            intakeId: row.intake_id,
            receivedAt: received.toISOString(),
            outcome: outcome as ReasonCase['outcome'],
            amount: amount === null || amount === undefined ? null : Number(amount),
            memberName: outcome === 'unidentified' ? null : row.member_name ?? null,
            userId: outcome === 'unidentified' ? null : row.matched_user_id ?? null,
            groupName: row.group_name,
            groupSlug: row.group_slug ?? null,
        });
    }
    const waiting = (c: ReasonCase) => (c.outcome === 'manual' ? 1 : 0);
    return cases.sort((a, b) => waiting(a) - waiting(b)
        || (waiting(a) ? b.receivedAt.localeCompare(a.receivedAt) : a.receivedAt.localeCompare(b.receivedAt)));
}

export function buildReceiptDashboard(rows: DashboardIntakeRow[], weeks: number, now: Date): ReceiptDashboard {
    const weekKeys = weekKeysFor(weeks, now);
    const empty = (): Record<DashboardOutcome, number> => ({ auto: 0, manual: 0, dismissed: 0, pending: 0, unidentified: 0 });
    const byWeek = new Map(weekKeys.map((k) => [k, empty()]));
    const totals = empty();
    let autoCents = 0;
    let manualCents = 0;
    const reasons = new Map<string, { code: string; label: string; manual: number; pending: number }>();
    const autoMinutes: number[] = [];
    const manualMinutes: number[] = [];
    let oldestPending: number | null = null;
    const groups = new Map<string, ReceiptDashboard['byGroup'][number]>();

    for (const row of rows) {
        const received = new Date(row.received_at);
        const week = byWeek.get(weekStart(received));
        if (!week) continue;
        const outcome = outcomeOf(row);
        week[outcome] += 1;
        totals[outcome] += 1;

        if (outcome === 'auto' || outcome === 'manual') {
            const cents = toCents(Number(row.voucher_amount ?? 0));
            if (outcome === 'auto') autoCents += cents; else manualCents += cents;
            if (row.voucher_created_at) {
                const minutes = Math.max(0, (new Date(row.voucher_created_at).getTime() - received.getTime()) / 60_000);
                (outcome === 'auto' ? autoMinutes : manualMinutes).push(minutes);
            }
        }
        if (outcome === 'pending' || outcome === 'unidentified') {
            const hours = (now.getTime() - received.getTime()) / 3_600_000;
            oldestPending = oldestPending === null ? hours : Math.max(oldestPending, hours);
        }
        const reason = reasonOf(row, outcome);
        if (reason) {
            const { code, label } = reason;
            const entry = reasons.get(code) ?? { code, label, manual: 0, pending: 0 };
            if (outcome === 'manual') entry.manual += 1; else entry.pending += 1;
            reasons.set(code, entry);
        }
        if (outcome !== 'dismissed') {
            const key = row.group_id ?? 'none';
            const g = groups.get(key) ?? { groupId: row.group_id, name: row.group_name || 'Sin grupo identificado', received: 0, auto: 0, manual: 0, pending: 0 };
            g.received += 1;
            if (outcome === 'auto') g.auto += 1;
            else if (outcome === 'manual') g.manual += 1;
            else g.pending += 1;
            groups.set(key, g);
        }
    }

    const registered = totals.auto + totals.manual;
    const round = (n: number | null) => (n === null ? null : Math.round(n));
    return {
        from: weekKeys[0],
        to: ecDay(now),
        weeks,
        totals: {
            ...totals,
            received: Object.values(totals).reduce((a, b) => a + b, 0),
            autoShare: registered > 0 ? totals.auto / registered : null,
            autoAmount: fromCents(autoCents),
            manualAmount: fromCents(manualCents),
        },
        byWeek: weekKeys.map((start) => ({ start, ...(byWeek.get(start) as Record<DashboardOutcome, number>) })),
        reasons: [...reasons.values()].sort((a, b) => b.manual + b.pending - (a.manual + a.pending) || a.label.localeCompare(b.label)),
        timing: {
            autoMinutes: round(median(autoMinutes)),
            manualMinutes: round(median(manualMinutes)),
            oldestPendingHours: round(oldestPending),
        },
        byGroup: [...groups.values()].sort((a, b) => b.received - a.received),
    };
}
