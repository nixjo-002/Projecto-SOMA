import { fromCents, toCents } from '@/utils/money';

// «Mis movimientos» del socio en un grupo (`GET /capital/mine/:group/history`, backend
// capital/member-history.ts): aportes, traspasos, retiros, el capital que salió a cada
// préstamo o actividad y lo que volvió con su ganancia. Igual que la app
// (mobile/src/member/moneyTimeline.ts); aquí solo se agrupa y se nombra.

export type MoneyEvent = {
    day: string;
    kind: 'deposit' | 'transferIn' | 'transferOut' | 'withdrawal' | 'funding' | 'return';
    bucket: 'fee' | 'extra' | 'agasajo' | 'soma';
    amount: number;
    earned?: number;
    operation?: string;
    period?: string;
};
export type MoneyHistory = { incomplete: number; events: MoneyEvent[] };
export type HistoryFilter = '' | 'savings' | 'operations';

export const ACTION_LABEL: Record<MoneyEvent['kind'], string> = {
    deposit: 'Aporte',
    withdrawal: 'Retiro',
    transferIn: 'Traspaso recibido',
    transferOut: 'Traspaso enviado',
    funding: 'Capital utilizado',
    return: 'Capital recuperado',
};
export const BUCKET_LABEL: Record<MoneyEvent['bucket'], string> = { fee: 'Cuotas', extra: 'Ahorro extra', agasajo: 'Agasajo', soma: 'Fondo SOMA' };

/** Une en una fila lo que el mismo día salió o volvió de una operación desde varias bolsas. */
export function timeline(events: MoneyEvent[]) {
    const groups = new Map<string, MoneyEvent[]>();
    events.forEach((e, i) => {
        const key = e.operation ? JSON.stringify([e.day, e.kind, e.operation]) : String(i);
        groups.set(key, [...(groups.get(key) ?? []), e]);
    });
    return Array.from(groups.values(), (items) => ({
        ...items[0],
        items,
        amount: fromCents(items.reduce((sum, e) => sum + toCents(e.amount), 0)),
        earned: fromCents(items.reduce((sum, e) => sum + toCents(e.earned ?? 0), 0)),
    }));
}

/** Filas visibles: una operación seguida, o el filtro Ahorro / Operaciones / Todo. */
export function historyRows(events: MoneyEvent[], filter: HistoryFilter, operation = '') {
    return timeline(events.filter((e) => (operation
        ? e.operation === operation
        : !filter || (filter === 'operations' ? !!e.operation : !e.operation))));
}

/** El signo con que se lee cada movimiento desde el ahorro del socio. */
export function direction(kind: MoneyEvent['kind']): 'in' | 'out' {
    return kind === 'deposit' || kind === 'transferIn' || kind === 'return' ? 'in' : 'out';
}
