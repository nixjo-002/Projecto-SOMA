/**
 * Estado de cuenta del socio (docs/estado-de-cuenta.md): todo lo que pagó en el ciclo, cada pago
 * con su número de comprobante y a qué se aplicó, lo que tiene por pagar y sus préstamos. Puro:
 * recibe filas ya leídas del libro (cargos, asignaciones de comprobantes, pagos con ahorro) y
 * devuelve las secciones; el PDF solo las dibuja (member-statement-pdf.ts).
 */
import { fromCents, toCents } from '../common/money';
import { BalanceCharge, PersonBalance, summarizeBalance } from '../receipts/balance-inquiry';

export interface StatementChargeRow {
    id: string;
    type: string;
    part?: number | string | null;
    period: string | null;
    amount: number | string;
    paid_amount: number | string | null;
    fine_amount: number | string | null;
    status: string;
    due_date: Date | string | null;
    loan_id?: string | null;
}

/** Una asignación de un comprobante a un cargo del socio (`amount` incluye la multa). */
export interface StatementAllocationRow {
    voucher_id: string;
    paid_on: Date | string;
    transaction_id: string | null;
    bank_name: string | null;
    voucher_amount: number | string;
    charge_id: string;
    amount: number | string;
    fine_amount: number | string | null;
}

/** Ahorro (de él o de otro socio) que pagó un cargo suyo (`internal_transfers`). */
export interface StatementTransferRow {
    to_charge_id: string;
    amount: number | string;
    fine_amount: number | string | null;
    date: Date | string;
    own: boolean;
}

export interface StatementLoanRow {
    id: string;
    amount: number | string;
    created_at: Date | string;
    term_months: number | null;
    interest_rate: number | string | null;
}

export interface StatementPayment {
    date: Date;
    reference: string | null;
    bank: string | null;
    /** Lo que de ese comprobante fue para este socio (multa incluida). */
    amount: number;
    fine: number;
    /** El comprobante fue más grande: el resto fue para otras personas (su familia). */
    shared: boolean;
    concepts: string[];
    /** Pagado con ahorro, no con un comprobante. */
    withSavings: boolean;
}

export interface StatementPending {
    concept: string;
    month: string;
    dueDate: Date | null;
    amount: number;
    fine: number;
}

export interface StatementLoan {
    date: Date;
    amount: number;
    termMonths: number | null;
    rate: number | null;
    capitalPaid: number;
    capitalPending: number;
    interestPaid: number;
    interestPending: number;
}

export interface MemberStatement {
    totals: {
        paid: number;
        byConcept: Array<{ concept: string; amount: number }>;
        finesPaid: number;
    };
    balance: PersonBalance;
    payments: StatementPayment[];
    pending: StatementPending[];
    loans: StatementLoan[];
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «ene 2027» a partir de «2027-01». */
export function monthLabel(period: string | null | undefined): string {
    const match = /^(\d{4})-(\d{2})$/.exec(String(period ?? ''));
    if (!match) return '';
    return `${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

/** Nombre del concepto como lo ve el socio. */
export function conceptLabel(type: string, part?: number | string | null): string {
    if (type === 'fee') return Number(part) > 0 ? 'Cuota de diciembre' : 'Cuota';
    return ({
        agasajo: 'Agasajo',
        adminFee: 'Gestión',
        loan_capital: 'Capital del préstamo',
        loan_interest: 'Interés del préstamo',
        loan_payment: 'Cuota del préstamo',
        fine: 'Multa',
        extra_activity: 'Actividad',
        extra_savings: 'Ahorro extra',
    } as Record<string, string>)[type] ?? 'Otro valor';
}

const cents = (value: number | string | null | undefined): number => toCents(Number(value ?? 0));
const day = (value: Date | string): Date => new Date(value);

export function buildMemberStatement(input: {
    charges: StatementChargeRow[];
    allocations: StatementAllocationRow[];
    transfers: StatementTransferRow[];
    loans: StatementLoanRow[];
    /**
     * Cada cargo pendiente ya evaluado como en «saldo» por WhatsApp: lo que falta, su multa al
     * día, si está atrasado y la fecha que ve el socio (la de diciembre adelantada, la de enero).
     */
    open: Array<BalanceCharge & { chargeId: string }>;
    userId: string;
    suspended: boolean;
}): MemberStatement {
    const chargeById = new Map(input.charges.map((c) => [c.id, c]));
    const label = (chargeId: string): string => {
        const c = chargeById.get(chargeId);
        if (!c) return 'Otro valor';
        const month = monthLabel(c.period);
        return `${conceptLabel(c.type, c.part)}${month ? ` ${month}` : ''}`;
    };

    // Dentro de un pago: por mes y luego cuota → agasajo → gestión → préstamo → multa.
    const RANK = ['fee', 'agasajo', 'adminFee', 'loan_capital', 'loan_interest', 'loan_payment', 'extra_activity', 'extra_savings', 'fine'];
    const order = (chargeId: string): string => {
        const c = chargeById.get(chargeId);
        const rank = c ? (RANK.indexOf(c.type) + 1 || RANK.length + 1) : RANK.length + 2;
        return `${c?.period ?? '9999-99'}|${String(rank).padStart(2, '0')}|${Number(c?.part ?? 0)}`;
    };

    // Pagos: un renglón por comprobante con lo que fue para este socio.
    const byVoucher = new Map<string, StatementAllocationRow[]>();
    for (const row of input.allocations) byVoucher.set(row.voucher_id, [...(byVoucher.get(row.voucher_id) ?? []), row]);
    const payments: StatementPayment[] = [...byVoucher.values()].map((rows) => {
        const amount = rows.reduce((sum, r) => sum + cents(r.amount), 0);
        return {
            date: day(rows[0].paid_on),
            reference: rows[0].transaction_id?.trim() || null,
            bank: rows[0].bank_name?.trim() || null,
            amount: fromCents(amount),
            fine: fromCents(rows.reduce((sum, r) => sum + cents(r.fine_amount), 0)),
            shared: cents(rows[0].voucher_amount) > amount,
            concepts: [...new Set([...rows].sort((a, b) => order(a.charge_id).localeCompare(order(b.charge_id))).map((r) => label(r.charge_id)))],
            withSavings: false,
        };
    });
    for (const t of input.transfers) {
        payments.push({
            date: day(t.date),
            reference: null,
            bank: null,
            amount: fromCents(cents(t.amount)),
            fine: fromCents(cents(t.fine_amount)),
            shared: false,
            concepts: [label(t.to_charge_id)],
            withSavings: true,
        });
    }
    payments.sort((a, b) => a.date.getTime() - b.date.getTime());

    // Totales por concepto (sin multa) y multas pagadas.
    const byConcept = new Map<string, number>();
    let finesPaid = 0;
    const add = (chargeId: string, amount: number | string, fine: number | string | null) => {
        const c = chargeById.get(chargeId);
        const concept = c ? conceptLabel(c.type, c.part) : 'Otro valor';
        const base = cents(amount) - cents(fine);
        finesPaid += cents(fine);
        if (c?.type === 'fine') { finesPaid += base; return; }
        byConcept.set(concept, (byConcept.get(concept) ?? 0) + base);
    };
    for (const r of input.allocations) add(r.charge_id, r.amount, r.fine_amount);
    for (const t of input.transfers) add(t.to_charge_id, t.amount, t.fine_amount);
    const paid = payments.reduce((sum, p) => sum + toCents(p.amount), 0);

    // Por pagar: cada cargo pendiente con lo que falta de su valor y su multa al día.
    const pending: StatementPending[] = input.open
        .filter((o) => toCents(o.base) + toCents(o.fine) > 0)
        .map((o) => {
            const c = chargeById.get(o.chargeId);
            return {
                concept: c ? conceptLabel(c.type, c.part) : 'Otro valor',
                month: monthLabel(c?.period),
                dueDate: o.dueDate,
                amount: fromCents(toCents(o.base)),
                fine: fromCents(toCents(o.fine)),
            };
        })
        .sort((a, b) => (a.dueDate?.getTime() ?? 0) - (b.dueDate?.getTime() ?? 0));

    const loans: StatementLoan[] = input.loans.map((loan) => {
        const own = input.charges.filter((c) => c.loan_id === loan.id);
        const sum = (types: string[], field: 'paid' | 'pending') => fromCents(own
            .filter((c) => types.includes(c.type))
            .reduce((total, c) => {
                const paidBase = cents(c.paid_amount) - cents(c.fine_amount);
                return total + (field === 'paid' ? paidBase : Math.max(0, cents(c.amount) - paidBase));
            }, 0));
        return {
            date: day(loan.created_at),
            amount: fromCents(cents(loan.amount)),
            termMonths: loan.term_months,
            rate: loan.interest_rate === null ? null : Number(loan.interest_rate),
            capitalPaid: sum(['loan_capital'], 'paid'),
            capitalPending: sum(['loan_capital'], 'pending'),
            interestPaid: sum(['loan_interest'], 'paid'),
            interestPending: sum(['loan_interest'], 'pending'),
        };
    }).sort((a, b) => a.date.getTime() - b.date.getTime());

    return {
        totals: {
            paid: fromCents(paid),
            byConcept: [...byConcept.entries()].filter(([, v]) => v > 0).map(([concept, v]) => ({ concept, amount: fromCents(v) })),
            finesPaid: fromCents(finesPaid),
        },
        balance: summarizeBalance(input.userId, input.open, input.suspended),
        payments,
        pending,
        loans,
    };
}
