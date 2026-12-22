// Cuotas para un socio que entra tarde (docs/arranque-ciclo-2027.md): se copian de lo que
// ya tienen asignado los demás socios del grupo. Puro.
import { fromCents, toCents } from '../common/money';

/** Solo las cuotas que se asignan a todos: cuota mensual, gestión y agasajo. */
export const COPYABLE_TYPES = ['fee', 'adminFee', 'agasajo'] as const;
const ORDER: string[] = [...COPYABLE_TYPES];

export interface TemplateSourceRow {
    user_id: string;
    type: string;
    period: string;
    /** 1 = cuota de diciembre cobrada en enero (docs/cuota-de-diciembre-en-enero.md). */
    part?: number | string | null;
    amount: number | string;
    due_date: Date | string;
}

/** Una parte más del mismo cargo (la cuota de diciembre dentro de la cuota de enero). */
export interface ChargeTemplatePart {
    part: number;
    amount: number;
    dueDate: string;
}

export interface ChargeTemplateItem {
    type: string;
    period: string;
    /** Monto total a crear: la parte 0 más las `extraParts`. */
    amount: number;
    dueDate: string;
    /** Cuántos socios tienen ese cargo. */
    members: number;
    /**
     * Partes adicionales que tienen los demás socios en el mismo mes y concepto (la cuota de
     * diciembre cobrada en enero): se crean junto con la cuota del mes, cada una con su vencimiento.
     */
    extraParts?: ChargeTemplatePart[];
}

/**
 * Un cargo por tipo y mes, con el monto y el vencimiento que tiene la mayoría de los socios
 * (si alguno quedó distinto, no se copia la excepción).
 */
export function buildChargeTemplate(rows: TemplateSourceRow[]): ChargeTemplateItem[] {
    const groups = new Map<string, TemplateSourceRow[]>();
    for (const row of rows) {
        if (!(COPYABLE_TYPES as readonly string[]).includes(row.type)) continue;
        const key = `${row.type}|${row.period}|${Number(row.part) || 0}`;
        groups.set(key, [...(groups.get(key) || []), row]);
    }
    const base = new Map<string, ChargeTemplateItem>();
    const extras: Array<{ key: string; part: ChargeTemplatePart }> = [];
    for (const list of groups.values()) {
        const votes = new Map<string, { amount: number; dueDate: string; users: Set<string> }>();
        for (const row of list) {
            const amount = Number(row.amount);
            const dueDate = new Date(row.due_date).toISOString();
            const key = `${amount}|${dueDate}`;
            const vote = votes.get(key) || { amount, dueDate, users: new Set<string>() };
            vote.users.add(row.user_id);
            votes.set(key, vote);
        }
        const best = [...votes.values()].sort((a, b) => b.users.size - a.users.size || a.dueDate.localeCompare(b.dueDate))[0];
        const part = Number(list[0].part) || 0;
        const key = `${list[0].type}|${list[0].period}`;
        if (part > 0) {
            extras.push({ key, part: { part, amount: best.amount, dueDate: best.dueDate } });
            continue;
        }
        base.set(key, {
            type: list[0].type,
            period: list[0].period,
            amount: best.amount,
            dueDate: best.dueDate,
            members: new Set(list.map((r) => r.user_id)).size,
        });
    }
    // Una parte adicional sin la cuota del mes no se copia sola (no tendría con qué elegirse).
    for (const { key, part } of extras.sort((a, b) => a.part.part - b.part.part)) {
        const item = base.get(key);
        if (!item) continue;
        item.extraParts = [...(item.extraParts || []), part];
        item.amount = fromCents(toCents(item.amount) + toCents(part.amount));
    }
    return [...base.values()].sort((a, b) => a.period.localeCompare(b.period) || ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
}

/** Monto de la parte 0 (la cuota del mes), sin las partes adicionales. */
export const basePartAmount = (item: ChargeTemplateItem): number =>
    fromCents(toCents(item.amount) - (item.extraParts || []).reduce((sum, p) => sum + toCents(p.amount), 0));
