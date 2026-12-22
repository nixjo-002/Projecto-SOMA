/**
 * «Saldo» por WhatsApp (docs/saldo-por-whatsapp.md): un socio escribe «saldo», «cuánto debo»,
 * «cuánto me toca pagar»… al número de SOMA y recibe lo mismo que ve en su panel: lo atrasado
 * con su multa y el próximo pago. SOMA solo responde: el socio escribió primero.
 *
 * Puro: detecta la pregunta y resume los cargos ya leídos (con su multa al día) por persona.
 */
import { fromCents, toCents } from '../common/money';

const normalize = (text: string): string =>
    text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9ñ\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

// Lo que pregunta cuánto se debe o cuánto toca pagar.
const ASKS_BALANCE = [
    /^(mi )?saldo$/,
    /\b(cual|cuanto) es mi saldo\b/,
    /\b(ver|saber|consultar|conocer|revisar|enviar|enviarme|mandar|mandarme|pasar|pasarme|dar|darme)( el| mi)? saldo\b/,
    /\bmi saldo\b[\w\s]{0,20}$/,
    /\bcuanto (le |les )?(debo|debemos|adeudo|adeudamos)\b/,
    /\bcuanto (tengo|tenemos|me toca|nos toca|me falta|nos falta|hay|debo|debemos) (que )?(pagar|cancelar|depositar|transferir|por pagar)\b/,
    /\bcuanto (es lo que|seria lo que) (debo|debemos|tengo que pagar|me toca pagar)\b/,
    /\bcuanto (me|nos) (falta|queda)( por| de)? (pagar|cancelar)?\b/,
    /\bcuanto (pago|pagamos|debo pagar|tengo pendiente|tenemos pendiente) (este mes|en este mes|ahora|hoy)\b/,
    /\b(que|cuanto) (es lo que )?(debo|tengo pendiente|tenemos pendiente)\b\s*$/,
    /\bestado de cuenta\b/,
    /\b(mis|los) valores pendientes\b/,
    /\b(cual|cuanto) es mi deuda\b/,
];

// Avisos de un pago ya hecho («ya pagué el saldo», «te envío el comprobante»): no es una pregunta.
const ABOUT_A_PAYMENT = /\b(pague|pagamos|ya pago|transferi|transferimos|deposite|depositamos|comprobante|adjunto|envio el|te envie|le envie|les envie|cancele)\b/;

export function isBalanceQuestion(text: string | null | undefined): boolean {
    const clean = normalize(String(text ?? ''));
    if (!clean || clean.length > 160) return false;
    if (ABOUT_A_PAYMENT.test(clean)) return false;
    return ASKS_BALANCE.some((pattern) => pattern.test(clean));
}

/** Un cargo pendiente ya leído: lo que falta de su base, su multa al día y su fecha para el socio. */
export interface BalanceCharge {
    userId: string;
    /** Lo que falta pagar del valor (sin multa). */
    base: number;
    /** Multa al día (0 si no está vencido). */
    fine: number;
    /** Ya pasó su fecha (Ecuador). */
    overdue: boolean;
    /** Fecha que ve el socio (la cuota de diciembre adelantada, la de enero mientras es enero). */
    dueDate: Date | null;
}

export interface PersonBalance {
    userId: string;
    /** Atrasado: lo que falta de los cargos vencidos, multa incluida. */
    overdue: number;
    overdueFine: number;
    /** Lo que vence en la fecha más cercana todavía por llegar, y esa fecha. */
    next: { amount: number; dueDate: Date } | null;
    /** Socio suspendido: ya no tiene calendario, se le dice todo lo que le falta. */
    suspendedTotal: number | null;
}

const EC_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
const ecDay = (d: Date): string => EC_DAY.format(d);

/** Resume los cargos pendientes de una persona: atrasado y próximo pago (puro, en centavos). */
export function summarizeBalance(userId: string, charges: BalanceCharge[], suspended = false): PersonBalance {
    const own = charges.filter((c) => c.userId === userId && toCents(c.base) + toCents(c.fine) > 0);
    if (suspended) {
        const total = own.reduce((sum, c) => sum + toCents(c.base) + toCents(c.fine), 0);
        const fine = own.reduce((sum, c) => sum + toCents(c.fine), 0);
        return { userId, overdue: 0, overdueFine: fromCents(fine), next: null, suspendedTotal: fromCents(total) };
    }
    const late = own.filter((c) => c.overdue);
    const overdueCents = late.reduce((sum, c) => sum + toCents(c.base) + toCents(c.fine), 0);
    const fineCents = late.reduce((sum, c) => sum + toCents(c.fine), 0);
    const upcoming = own.filter((c) => !c.overdue && c.dueDate);
    let next: PersonBalance['next'] = null;
    if (upcoming.length) {
        const first = upcoming.map((c) => ecDay(c.dueDate as Date)).sort()[0];
        const same = upcoming.filter((c) => ecDay(c.dueDate as Date) === first);
        next = {
            amount: fromCents(same.reduce((sum, c) => sum + toCents(c.base), 0)),
            dueDate: same.reduce((max, c) => ((c.dueDate as Date) > max ? (c.dueDate as Date) : max), same[0].dueDate as Date),
        };
    }
    return { userId, overdue: fromCents(overdueCents), overdueFine: fromCents(fineCents), next, suspendedTotal: null };
}
