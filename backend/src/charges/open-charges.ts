import type { PoolClient } from 'pg';
import { DatabaseService } from '../database.service';
import { advanceFeeDisplay } from '../notifications/notification-automation.service';
import { checkOverdue } from '../notifications/fine-utils';
import type { BalanceCharge } from '../receipts/balance-inquiry';
import type { ChargesService } from './charges.service';

const EC_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
const ecDay = (d: Date): string => EC_DAY.format(d);
const ecMonthKey = (d: Date): string => ecDay(d).slice(0, 7);

/**
 * Evalúa cargos pendientes como los ve el socio (docs/saldo-por-whatsapp.md): lo que falta de su
 * valor, la multa al día, si ya pasó su fecha (Ecuador) y la fecha que se le muestra (la cuota de
 * diciembre adelantada lleva la de enero mientras no pase). Lo comparten «saldo» por WhatsApp y
 * el estado de cuenta (docs/estado-de-cuenta.md).
 */
export async function evaluateOpenCharges(
    charges: ChargesService,
    db: DatabaseService,
    groupId: string,
    rows: Array<Record<string, unknown>>,
    paymentDayOfMonth: unknown,
    now: Date,
): Promise<Array<BalanceCharge & { chargeId: string }>> {
    const monthKey = ecMonthKey(now);
    const today = ecDay(now);
    const out: Array<BalanceCharge & { chargeId: string }> = [];
    for (const charge of rows) {
        if (charge.status !== 'pending' && charge.status !== 'partial') continue;
        const base = Number(charge.amount) - (Number(charge.paid_amount || 0) - Number(charge.fine_amount || 0));
        const realDue = charge.due_date ? new Date(charge.due_date as Date) : null;
        // Atrasado = ya pasó su fecha (la gestión o el capital consolidado también, aunque no multen).
        const overdue = !!realDue && ecDay(realDue) < today;
        const fines = checkOverdue({ type: String(charge.type), status: String(charge.status), due_date: realDue as Date, interest_waived: charge.interest_waived as boolean }, now);
        const fine = fines ? await charges.liveFineForCharge(db as unknown as PoolClient, charge, groupId, now) : 0;
        const shown = advanceFeeDisplay(charge as { type: string; part?: number; period?: string; due_date: Date }, monthKey, paymentDayOfMonth);
        const shownDue = shown?.dueDate ? new Date(shown.dueDate) : null;
        const dueDate = shownDue && ecDay(shownDue) >= today ? shownDue : realDue;
        out.push({ chargeId: String(charge.id), userId: String(charge.user_id), base: Math.max(0, base), fine, overdue, dueDate });
    }
    return out;
}
