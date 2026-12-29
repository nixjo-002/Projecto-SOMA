// Estado de cuenta de la caja del grupo (respuesta de GET /charges/group/:id/cash-statement/:year).
// El backend ya ordena y acumula los saldos en centavos; acá solo se filtra, agrupa y resume el mes.

import { fromCents, toCents } from '@/utils/money';

export type CashEntryKind = 'payment' | 'loan' | 'movement_in' | 'movement_out' | 'movement_recovery' | 'closeout_payout' | 'closeout_reversal'
    | 'admin_fee_payout' | 'admin_fee_reversal' | 'soma_fines' | 'sale' | 'investment' | 'withdrawal';

export interface CashEntry {
    id: string;
    kind: CashEntryKind;
    memberId?: string;
    month: string;
    day: string;
    at: string;
    amount: number;
    balanceAfter: number;
    title: string;
    detail?: string | null;
    breakdown?: { concept?: string; member?: string; period?: string; label: string; amount: number; partial?: boolean }[];
    refId?: string | null;
    /** Entrada a la que va pegada (la multa al Fondo SOMA, a su pago). */
    parentId?: string | null;
}

/** Fila del estado de cuenta con lo que va pegado debajo (la multa de ese pago). */
export type CashRow = CashEntry & { attached: CashEntry[] };

export interface CashMonth { month: string; opening: number; closing: number; income: number; outflow: number }

export interface CashStatementData { year: number; entries: CashEntry[]; months: CashMonth[]; balance: number }

export type CashFilter = 'all' | 'members' | 'loans' | 'unofficial' | 'adminFee' | 'fines' | 'closeout' | 'capital';

export const CASH_FILTERS: { value: CashFilter; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'members', label: 'Pagos de socios' },
    { value: 'loans', label: 'Desembolsos' },
    { value: 'unofficial', label: 'Otros movimientos' },
    { value: 'adminFee', label: 'Administración' },
    { value: 'fines', label: 'Multas' },
    { value: 'capital', label: 'Actividades y retiros' },
    { value: 'closeout', label: 'Cierre' },
];

// Un comprobante mixto sigue siendo un solo ingreso. En el filtro solo
// se suma la parte del concepto consultado, sin alterar su saldo real.
export function paymentShare(entry: CashEntry, filter: CashFilter): number | null {
    if (entry.kind !== 'payment' || (filter !== 'adminFee' && filter !== 'fines')) return null;
    const concept = filter === 'fines' ? 'fine' : 'adminFee';
    const parts = entry.breakdown?.filter(line => line.concept === concept);
    return parts?.length ? fromCents(parts.reduce((sum, line) => sum + toCents(line.amount), 0)) : null;
}

export function matchesCashFilter(entry: CashEntry, filter: CashFilter): boolean {
    switch (filter) {
        case 'members': return entry.kind === 'payment';
        case 'loans': return entry.kind === 'loan';
        case 'unofficial': return entry.kind === 'movement_in' || entry.kind === 'movement_out' || entry.kind === 'movement_recovery';
        case 'adminFee': return entry.kind === 'admin_fee_payout' || entry.kind === 'admin_fee_reversal' || paymentShare(entry, filter) !== null;
        case 'fines': return entry.kind === 'soma_fines' || paymentShare(entry, filter) !== null;
        case 'capital': return ['sale', 'investment', 'withdrawal'].includes(entry.kind);
        case 'closeout': return entry.kind === 'closeout_payout' || entry.kind === 'closeout_reversal';
        default: return true;
    }
}

/**
 * Entradas del mes, del más reciente al más antiguo, agrupadas por día (como la app del banco). La
 * multa que vino en un pago va pegada debajo de él (`attached`); un filtro o búsqueda que coincide
 * con la multa trae también su pago.
 */
export function cashDays(entries: CashEntry[], month: string, filter: CashFilter = 'all', search = '') {
    const q = search.trim().toLocaleLowerCase('es');
    const inMonth = entries.filter((e) => e.month === month);
    const ids = new Set(inMonth.map((e) => e.id));
    const attached = new Map<string, CashEntry[]>();
    for (const e of inMonth) {
        if (e.parentId && ids.has(e.parentId)) attached.set(e.parentId, [...(attached.get(e.parentId) ?? []), e]);
    }
    const text = (e: CashEntry) => `${e.title} ${e.detail ?? ''}`.toLocaleLowerCase('es');
    const rows: CashRow[] = inMonth
        .filter((e) => !(e.parentId && ids.has(e.parentId)))
        .map((e) => ({ ...e, attached: filter === 'adminFee' ? [] : attached.get(e.id) ?? [] }))
        .filter((row) => [row, ...row.attached].some((e) => matchesCashFilter(e, filter)))
        .filter((row) => !q || [row, ...row.attached].some((e) => text(e).includes(q)))
        .reverse();
    const days: { day: string; rows: CashRow[] }[] = [];
    for (const row of rows) {
        const last = days.at(-1);
        if (last && last.day === row.day) last.rows.push(row);
        else days.push({ day: row.day, rows: [row] });
    }
    return days;
}

/** Saldo al cierre de cada día del mes, arrancando del saldo con que empezó (para la gráfica). */
export function cashMonthSeries(entries: CashEntry[], month: CashMonth) {
    const points = [{ date: `${month.month}-01`, balance: month.opening }];
    for (const entry of entries) {
        if (entry.month !== month.month) continue;
        const last = points.at(-1)!;
        if (points.length > 1 && last.date === entry.day) last.balance = entry.balanceAfter;
        else points.push({ date: entry.day, balance: entry.balanceAfter });
    }
    return points;
}

/** Cuánto entró y salió del mes por tipo, para el resumen de arriba. */
export function cashMonthBreakdown(entries: CashEntry[], month: string) {
    const sum = (kinds: CashEntryKind[]) => fromCents(entries
        .filter((e) => e.month === month && kinds.includes(e.kind))
        .reduce((total, e) => total + Math.abs(toCents(e.amount)), 0));
    return {
        sales: sum(['sale']),
        investments: sum(['investment']),
        withdrawals: sum(['withdrawal']),
        members: sum(['payment']),
        loans: sum(['loan']),
        unofficialIn: sum(['movement_in', 'movement_recovery']),
        unofficialOut: sum(['movement_out']),
        closeout: fromCents(toCents(sum(['closeout_payout'])) - toCents(sum(['closeout_reversal']))),
        // Gestión entregada a la administración (docs/pago-de-gestion.md), neta de reversiones.
        adminFee: fromCents(toCents(sum(['admin_fee_payout'])) - toCents(sum(['admin_fee_reversal']))),
        // Multas que pasan al Fondo SOMA (docs/multas-al-fondo-soma.md).
        somaFines: sum(['soma_fines']),
    };
}

// Una multa adjunta aporta contexto a su pago. Al filtrar, sumar solo las
// operaciones del tipo elegido, sin arrastrar el importe de la fila padre.
export function filteredNet(days: ReturnType<typeof cashDays>, filter: CashFilter) {
  let cents = 0;
  for (const day of days) for (const row of day.rows) {
    for (const item of [row, ...row.attached]) {
      if (matchesCashFilter(item, filter)) cents += toCents(paymentShare(item, filter) ?? item.amount);
    }
  }
  return fromCents(cents);
}
