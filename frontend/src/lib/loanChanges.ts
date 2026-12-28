// Cambios de plazo y liquidaciones de préstamos (backend loans/loan-changes.service.ts).
// Los montos llegan en CENTAVOS enteros, igual que en la app.

export interface LoanChange {
    id: string;
    status: 'pending' | 'approved' | string;
    name: string;
    requester: string;
    months: number;
    total: number;
    capital: number;
    interest: number;
    extra: number;
    schedule: { period: string; capital: number; interest: number }[];
}

/** Lo que pidió el socio, en las mismas palabras que la app. */
export function loanChangeTitle(change: Pick<LoanChange, 'months' | 'status'>): string {
    if (change.months) return `Ampliar a ${change.months} cuotas`;
    return change.status === 'approved' ? 'Cobro pendiente' : 'Liquidación anticipada';
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «enero 2027», como la app. */
export function loanPeriodName(period: string): string {
    return `${MONTHS[Number(period.slice(5, 7)) - 1] ?? period} ${period.slice(0, 4)}`;
}
