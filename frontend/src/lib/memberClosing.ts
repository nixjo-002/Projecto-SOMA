import { fromCents, toCents } from '@/utils/money';

// Cierre estimado del socio (`GET /loan-suggestions/mine/closing/:group`, backend
// loan-suggestions/member-closing.ts): lo calcula el backend con las mismas reglas del cierre;
// aquí solo se elige qué decir y en qué orden. Mismos textos que la app.

export type MemberClosing =
    | { available: false }
    | {
        available: true;
        fee: number;
        agasajo: number;
        extra: number;
        interest: number;
        total: number;
        pending: number;
        refund: boolean;
        attributed: number;
        thresholdPercent: number;
        goal: number;
        ownPaid: number;
        ownPending: number;
        gap: number;
        basis: 'cycle' | 'previous_cycle' | string | null;
    };

export type ClosingImpact = { before: number; after: number; cost: number; difference: number };

/** Partes del total, en el orden de la app, sin las que valen cero. */
export function closingParts(d: Extract<MemberClosing, { available: true }>) {
    return [
        { key: 'fee', label: 'Cuotas', amount: d.fee, color: '#1E4D2B' },
        { key: 'agasajo', label: 'Agasajo', amount: d.agasajo, color: '#C9A24A' },
        { key: 'extra', label: 'Ahorro extra con rendimiento', amount: d.extra, color: '#2F5FA8' },
        { key: 'interest', label: 'Reparto de intereses', amount: d.interest, color: '#9A6FC0' },
    ].filter((p) => p.amount > 0);
}

/** Título y texto de «cómo influyen tus pagos». */
export function closingStatus(d: Extract<MemberClosing, { available: true }>, money: (n: number) => string) {
    if (d.attributed <= 0) return { tone: 'plain' as const, title: 'Todavía no hay intereses estimados', text: 'La estimación puede cambiar cuando el grupo cobre intereses.' };
    if (d.gap > 0) return { tone: 'warn' as const, title: 'Cómo influyen tus pagos', text: `Con los pagos previstos, recibirías ${money(d.interest)} de intereses. La diferencia para alcanzar la meta no es una deuda.` };
    if (d.ownPaid >= d.goal) return { tone: 'plain' as const, title: 'Ya alcanzaste la meta estimada', text: 'Los intereses que ya pagaste cubren la meta actual del grupo.' };
    return { tone: 'plain' as const, title: 'Vas por buen camino', text: 'Si pagas tus cuotas pendientes, se estima que alcanzarás la meta del grupo.' };
}

export function basisText(basis: string | null) {
    return basis === 'cycle' ? 'Se usa el ritmo de préstamos del ciclo actual.'
        : basis === 'previous_cycle' ? 'Se usa el ritmo de préstamos del ciclo anterior.'
            : 'No se estiman nuevos préstamos.';
}

/**
 * Efecto de un préstamo en el cierre. Solo se muestra si el backend costeó el mismo
 * préstamo que ve el socio (mismo interés total que `buildLoanSchedule`); si no, null.
 */
export function loanImpact(impact: ClosingImpact | null | undefined, scheduleInterest: number) {
    if (!impact || toCents(impact.cost) !== toCents(scheduleInterest)) return null;
    return impact.difference;
}

export function impactText(difference: number, money: (n: number) => string) {
    if (toCents(difference) === 0) return 'El aumento del reparto cubriría justo el costo del préstamo.';
    return difference > 0
        ? `Tras descontar el costo del préstamo, el resultado estimado sería ${money(difference)} mayor que sin pedirlo.`
        : `Tras descontar el costo del préstamo, el resultado estimado sería ${money(fromCents(Math.abs(toCents(difference))))} menor que sin pedirlo.`;
}
