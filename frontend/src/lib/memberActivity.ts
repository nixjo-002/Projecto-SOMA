// Campana de actividad del socio (misma lista que la app, mobile/src/member/activity.ts):
// vencimientos de la semana, atrasos y cierre aprobado de cada grupo, más los últimos
// comprobantes y solicitudes de préstamo. Los datos llegan ya calculados del gateway
// (`member/panel`); aquí solo se arman los avisos y se recuerda cuáles ya leyó.
// Sin importar memberPanel: la campana va en la barra de todas las páginas del socio y ese
// módulo arrastra el cálculo de multas (presupuesto de JavaScript por página).
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const shortDay = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS_SHORT[Number(day.slice(5, 7)) - 1]}`;
const toUtc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const daysUntil = (day: string, today: string) => Math.round((toUtc(day) - toUtc(today)) / 86_400_000);

const TITLES = {
    loan_pending: 'Solicitud de préstamo en revisión',
    loan_approved: 'Préstamo aprobado',
    loan_rejected: 'Solicitud de préstamo rechazada',
    loan_cancelled: 'Solicitud cancelada',
    receipt_processing: 'Procesando comprobante',
    receipt_registered: 'Comprobante registrado',
    receipt_review: 'Comprobante en revisión',
    receipt_dismissed: 'Comprobante descartado',
} as const;

export type ActivityEvent = { id: string; kind: string; at: string };
export type PanelCard = {
    today: string;
    due: { overdueTotal: number; next: { dueDay: string; total: number } | null };
    closeout: { entitlement: number; paid: number; remaining: number } | null;
};
export type PanelGroup = {
    id: string; name: string; slug: string; activity?: ActivityEvent[]; card?: PanelCard;
    /** «A mi cargo» (`member/responsibilities`): la persona de la que es responsable en ese grupo. */
    account?: { id: string; label: string };
    /** Sus avisos le llegan al responsable (`notification_mode` both o head_only). */
    notify?: boolean;
};

export type Activity = {
    key: string;
    groupName: string;
    href: string;
    title: string;
    detail: string;
    priority: boolean;
    kind: 'pay' | 'receipt' | 'loan' | 'group';
    order: number;
};

const MONEY = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n: number) => `${n < 0 ? '-' : ''}$${MONEY.format(Math.abs(Number(n) || 0))}`;

export function activityFor(groups: PanelGroup[]): Activity[] {
    const items: Activity[] = [];
    for (const source of groups) {
        // Una cuenta a su cargo solo avisa si sus avisos le llegan; abre el grupo en esa cuenta.
        if (source.account && !source.notify) continue;
        const account = source.account;
        const group = account
            ? { ...source, id: `${source.id}/${account.id}`, name: `${account.label} · ${source.name}` }
            : source;
        const suffix = account ? `?cuenta=${encodeURIComponent(account.id)}` : '';
        const base = `/groups/${group.slug}`;
        const card = group.card;
        if (card) {
            if (card.closeout) {
                items.push({
                    key: `${group.id}/close/${card.closeout.paid}/${card.closeout.remaining}`,
                    groupName: group.name, href: base + suffix, kind: 'group', priority: false, order: 0,
                    title: 'Cierre del grupo aprobado',
                    detail: card.closeout.remaining > 0 ? `${money(card.closeout.remaining)} por recibir` : 'Entrega completada',
                });
            } else {
                if (card.due.overdueTotal > 0) {
                    items.push({
                        key: `${group.id}/overdue/${card.due.overdueTotal}`,
                        groupName: group.name, href: `${base}/pagos${suffix}`, kind: 'pay', priority: true, order: -1,
                        title: account ? 'Pagos atrasados' : 'Tienes pagos atrasados',
                        detail: `${money(card.due.overdueTotal)} pendientes`,
                    });
                }
                const next = card.due.next;
                if (next) {
                    const days = daysUntil(next.dueDay, card.today);
                    if (days >= 0 && days <= 7) {
                        items.push({
                            key: [group.id, next.dueDay, next.total, days <= 1 ? days : 'week'].join('/'),
                            groupName: group.name, href: `${base}/pagos${suffix}`, kind: 'pay', priority: true, order: days,
                            title: days === 0 ? (account ? 'Pago que vence hoy' : 'Tu pago vence hoy') : days === 1 ? (account ? 'Pago que vence mañana' : 'Tu pago vence mañana') : 'Pago próximo',
                            detail: `${money(next.total)} · ${shortDay(next.dueDay)}`,
                        });
                    }
                }
            }
        }
        for (const event of group.activity ?? []) {
            if (!Object.hasOwn(TITLES, event.kind)) continue;
            const time = Date.parse(event.at);
            if (!Number.isFinite(time)) continue;
            const day = new Date(time - 5 * 3_600_000).toISOString().slice(0, 10);
            const loan = event.kind.startsWith('loan_');
            items.push({
                key: [group.id, event.id, event.kind].join('/'),
                groupName: group.name, href: `${base}/${loan ? 'prestamo' : 'pagos'}${suffix}`,
                kind: loan ? 'loan' : 'receipt', priority: false, order: -time,
                title: TITLES[event.kind as keyof typeof TITLES],
                detail: `${shortDay(day)} ${day.slice(0, 4)}`,
            });
        }
    }
    return items.sort((a, b) => Number(b.priority) - Number(a.priority) || a.order - b.order);
}

/** Leídos guardados en el navegador (máximo 300 claves, como en la app). */
export function parseRead(text: string | null): string[] {
    try {
        const keys: unknown = JSON.parse(text || '[]');
        return Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string').slice(0, 300) : [];
    } catch {
        return [];
    }
}

export const readKey = (userId: string) => `soma-activity-read:${userId}`;
