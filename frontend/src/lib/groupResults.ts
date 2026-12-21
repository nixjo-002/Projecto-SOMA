// Resultados del grupo para el socio (`GET /capital/mine/:group/results`, backend
// capital/group-results.ts): lo mismo que la app muestra en «Resultados». Aquí solo se
// da forma para dibujar; ningún importe se recalcula en el navegador.

export type GroupResults = {
    year: number;
    inflows: number;
    inUse: number | null;
    sources: { vouchers: number; sales: number; movements: number; repayments: number };
    months: { period: string; amount: number }[];
    loans: { count: number; lent: number; returned: number; pending: number; interest: number; expected: number };
    activities: { count: number; invested: number; recovered: number; gain: number; loss: number; exposed: number };
    missing: number;
    books: boolean;
    asOf: string;
};

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function monthName(period: string) {
    return MONTHS[Number(period.slice(5, 7)) - 1] ?? period;
}

/** Barras de las entradas por mes: alto relativo al mayor mes (mínimo visible 4 %). */
export function monthBars(months: GroupResults['months']) {
    const max = Math.max(0, ...months.map((m) => m.amount));
    return months.map((m) => ({
        period: m.period,
        label: monthName(m.period),
        initial: monthName(m.period).charAt(0),
        amount: m.amount,
        height: max > 0 ? Math.max(m.amount > 0 ? 4 : 0, Math.round((100 * m.amount) / max)) : 0,
    }));
}

/** Parte del capital en uso que está en préstamos (el resto, actividades abiertas). */
export function loanShare(results: GroupResults) {
    const total = results.inUse ?? 0;
    return total > 0 ? Math.min(100, Math.max(0, (100 * results.loans.pending) / total)) : 0;
}
