// Inicio del socio en la web, el mismo que el de la app (mobile/src/member/panelGroups.ts y
// homeSummary.ts): qué grupo destacar y qué decir de cada uno. Los números llegan ya
// calculados del gateway (`member/panel`, la misma ruta que usa la campana); aquí solo se
// elige y se ordena. Si cambias una regla, cámbiala también en la app.
// Sin importar memberPanel (arrastra el cálculo de multas): el Inicio solo necesita la fecha.
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "15 de diciembre" (con año si no es el del día de referencia), igual que la app. */
export function longDay(day: string, reference?: string): string {
    const [y, m, d] = day.split('-').map(Number);
    return `${d} de ${MONTHS[m - 1]}${reference && reference.slice(0, 4) !== String(y) ? ` de ${y}` : ''}`;
}

/** "Miércoles, 23 de diciembre". */
export function weekdayLong(day: string): string {
    const [y, m, d] = day.split('-').map(Number);
    const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return `${weekday[0].toUpperCase()}${weekday.slice(1)}, ${d} de ${MONTHS[m - 1]}`;
}

export type HomeCard = {
    today: string;
    january?: { total: number; pending: number; period: string };
    savings: { saved: number; target: number; pct: number; fee: number; agasajo: number };
    due: { overdueTotal: number; overdueSince?: string | null; next: { dueDay: string; total: number; count: number } | null };
    loans: { remaining: number }[];
    closeout: { entitlement: number; paid: number; remaining: number } | null;
};

export type HomeGroup = {
    id: string;
    name: string;
    slug: string;
    cycleYear: number;
    memberCount: number;
    canManage: boolean;
    card?: HomeCard;
};

/** Abiertos y con cierre aprobado, en el orden en que llegan. */
export function groupSections(groups: HomeGroup[]) {
    const open: HomeGroup[] = [];
    const closed: HomeGroup[] = [];
    for (const group of groups) (group.card?.closeout ? closed : open).push(group);
    return { open, closed };
}

const byDay = (first?: string | null, second?: string | null) => (first || '9999-12-31').localeCompare(second || '9999-12-31');

/**
 * El grupo destacado es el del atraso más antiguo; si no hay atrasos, el del pago más próximo.
 * Los demás con pagos van en «Otros pagos»; los que tienen préstamo, en «Grupos con préstamos».
 */
export function panelGroups(groups: HomeGroup[], recentSlug?: string | null) {
    const { open, closed } = groupSections(groups);
    const tie = (a: HomeGroup, b: HomeGroup) => a.id.localeCompare(b.id);
    const overdue = groups.filter((g) => (g.card?.due.overdueTotal ?? 0) > 0)
        .sort((a, b) => byDay(a.card?.due.overdueSince, b.card?.due.overdueSince) || tie(a, b));
    const upcoming = groups.filter((g) => g.card?.due.next)
        .sort((a, b) => byDay(a.card?.due.next?.dueDay, b.card?.due.next?.dueDay) || tie(a, b));
    const featured = overdue[0] ?? upcoming[0] ?? open[0] ?? closed[0];
    const previous = groups.find((g) => g.slug === recentSlug && g !== featured);
    const payments = Array.from(new Set([...overdue, ...upcoming])).filter((g) => g !== featured);
    const loans = groups.filter((g) => g.card?.loans.some((loan) => loan.remaining > 0));
    return { open, closed, featured, previous, payments, loans };
}

export type HomeLine = { label: string; amount: number | null; overdue: boolean };

/** La línea que resume un grupo: atraso, enero adelantado, próximo pago o nada pendiente. */
export function homeSummary({ due, closeout, today, january }: HomeCard): HomeLine {
    if (due.overdueTotal > 0) {
        return { label: due.overdueSince ? `Atraso desde el ${longDay(due.overdueSince, today)}` : 'Pago atrasado', amount: due.overdueTotal, overdue: true };
    }
    if (january && january.pending > 0 && today.slice(0, 7) <= january.period) {
        return { label: 'Pendiente de enero · incluye diciembre adelantado', amount: january.pending, overdue: false };
    }
    if (due.next) {
        return { label: due.next.dueDay === today ? 'Vence hoy' : `Próximo pago · ${longDay(due.next.dueDay, today)}`, amount: due.next.total, overdue: false };
    }
    return { label: closeout ? 'Ciclo cerrado' : 'Sin pagos pendientes', amount: null, overdue: false };
}

/** Último grupo que abrió en este navegador, para «Último grupo consultado». */
/** La pose de SOMA en la tarjeta del grupo (como la app): ninguna con atraso. Puro. */
export function summaryPose(card: HomeCard): 'success' | 'calendar' | 'saving' | null {
    if (card.due.overdueTotal > 0) return null;
    if (card.closeout) return 'success';
    return homeSummary(card).amount !== null ? 'calendar' : 'saving';
}

export const recentGroupKey = (userId: string) => `soma-recent-group:${userId}`;
