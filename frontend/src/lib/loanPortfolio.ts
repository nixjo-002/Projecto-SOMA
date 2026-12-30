import type { LoanRecord, Member, ChargeVoucher } from '@/app/admin/groups/[slug]/types';
import { roundMoney } from '@/utils/money';
import { Fee } from '@/app/admin/groups/[slug]/types';
import { computeLoanSplit } from '@/utils/financialUtils';
import { formatMemberName } from '@/lib/memberName';

export type LoanMember = Pick<Member, 'id' | 'first_name' | 'last_name'> & Partial<Pick<Member, 'user_id' | 'middle_name' | 'second_last_name' | 'status'>>;
import type { FineDetail } from '@/lib/fineDetail';
export const round2 = (value: number) => roundMoney(value);
export const loanIdOf = (fee: Fee): string | undefined => fee.loan_id || fee.notes?.match(/Préstamo\s+([a-f0-9-]+)/)?.[1] || undefined;
export const loanChargeTypes = new Set(['loan_capital', 'loan_interest', 'loan_payment']);
const capitalChargeTypes = new Set(['loan_capital', 'loan_payment']);

/** Un préstamo con dinero cobrado no se borra (el backend lo rechaza: arrastraría los pagos); se usa Reestructurar. */
export function loanHasPayments(loanId: string, fees: Fee[]): boolean {
    return fees.some(fee => loanIdOf(fee) === loanId && (Number(fee.paid_amount || 0) > 0 || (fee.vouchers || []).length > 0));
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });

function ecuadorParts(date: Date) {
    const parts = dayFormat.formatToParts(date);
    const get = (type: string) => parts.find(part => part.type === type)?.value || '';
    return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')) };
}

export function periodOf(date: Date) {
    const { year, month } = ecuadorParts(date);
    return `${year}-${String(month).padStart(2, '0')}`;
}

export function dateKey(date: Date) {
    const { year, month, day } = ecuadorParts(date);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function netPaid(fee: Fee) {
    return Math.max(0, Number(fee.paid_amount || 0) - Number(fee.fine_amount || 0));
}

export function pendingOf(fee: Fee) {
    if (fee.status === 'paid' || (fee.type === 'loan_interest' && fee.interest_waived)) return 0;
    return Math.max(0, Number(fee.amount || 0) - netPaid(fee));
}

export function amountPaidInPeriod(fees: Fee[], period: string) {
    const seen = new Set<string>();
    return round2(fees.reduce((sum, fee) => {
        // La consulta de grupo ya descuenta las multas y usa la fecha de Caja.
        if (fee.loan_collections !== undefined) return sum + Number(fee.loan_collections?.[period] ?? 0);
        return sum + (fee.vouchers || []).reduce((voucherSum: number, voucher: ChargeVoucher) => {
            const allocationId = voucher.allocation_id || `${fee.id}:${voucher.id || voucher.date}:${voucher.amount}`;
            // Un comprobante sin fecha sigue impidiendo la eliminación, pero no se asigna a un mes.
            if (seen.has(allocationId) || !voucher.date) return voucherSum;
            const paidAt = new Date(voucher.date);
            if (Number.isNaN(paidAt.getTime()) || periodOf(paidAt) !== period) return voucherSum;
            seen.add(allocationId);
            return voucherSum + Math.max(0, Number(voucher.amount || 0) - Number(voucher.fine_amount || 0));
        }, 0);
    }, 0));
}

export type DueDay = { day: string; charges: Fee[]; fines: FineDetail[] };

function groupArrears(open: { day: string; fee: Fee }[], today: string, fines: FineDetail[]) {
    const byDay = new Map<string, DueDay>();
    const getDay = (day: string) => {
        const group = byDay.get(day) ?? { day, charges: [], fines: [] };
        byDay.set(day, group);
        return group;
    };
    const overdueIds = new Set<string>();
    for (const { day, fee } of open) {
        if (day >= today) continue;
        getDay(day).charges.push(fee);
        overdueIds.add(fee.id);
    }
    const otherFines: FineDetail[] = [];
    for (const fine of fines) {
        // Solo la multa propia de un cargo vencido, o una multa independiente ya vencida.
        if (fine.pending > 0 && (fine.registered ? fine.due < today : overdueIds.has(fine.id))) {
            getDay(fine.due).fines.push(fine);
        } else {
            otherFines.push(fine);
        }
    }
    const arrears = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)).map(group => {
        const base = group.charges.reduce((sum, fee) => sum + pendingOf(fee), 0);
        const penalty = group.fines.reduce((sum, fine) => sum + fine.pending, 0);
        return { ...group, penalty, total: round2(base + penalty) };
    });
    return { arrears, otherFines };
}

export function summarizeLoans(loans: LoanRecord[], fees: Fee[], members: LoanMember[], currentPeriod: string, currentDay: string, fines?: Map<string, FineDetail[]>) {
    const activeLoans = loans.filter(loan => ['active', 'approved'].includes(loan.status));
    const paidThisMonth = amountPaidInPeriod(fees.filter(fee => loanChargeTypes.has(fee.type)), currentPeriod);

    const rows = activeLoans.map(loan => {
        const loanFees = fees.filter(fee => loanIdOf(fee) === loan.id && loanChargeTypes.has(fee.type));
        const split = computeLoanSplit(loan);
        const member = members.find(item => item.id === loan.user_id || item.user_id === loan.user_id);
        const isSuspended = member?.status === 'suspended';
        const memberName = member ? formatMemberName(member) || 'Miembro no disponible' : 'Miembro no disponible';

        let capitalPending = 0;
        let paidCapital = 0;
        let currentExpected = 0;
        let currentCovered = 0;

        loanFees.forEach(fee => {
            const amount = Number(fee.amount || 0);
            const paid = netPaid(fee);
            const legacy = fee.type === 'loan_payment';
            const capitalBase = fee.type === 'loan_capital' ? amount : legacy ? Math.min(amount, split.capitalPerMonth) : 0;
            // La aplicación de capital de cuotas históricas coincide con la regla que
            // usa backend al consolidar o condonar intereses de préstamos antiguos.
            const capitalPaid = fee.type === 'loan_capital' ? Math.min(capitalBase, paid) : legacy ? Math.min(capitalBase, paid) : 0;
            capitalPending += Math.max(0, capitalBase - capitalPaid);
            paidCapital += capitalPaid;

            if (fee.period === currentPeriod) {
                currentExpected += amount;
                currentCovered += Math.min(amount, paid);
            }
        });

        const installments = loanFees.filter(fee => capitalChargeTypes.has(fee.type));
        const installmentsPaid = installments.filter(fee => fee.status === 'paid').length;
        // El atraso se mide a hoy, aunque el mes elegido no tenga una cuota.
        // Capital e interés de una misma fecha constituyen un solo vencimiento.
        const open = loanFees.filter(fee => pendingOf(fee) > 0.009)
            .map(fee => ({ fee, day: dateKey(new Date(fee.due_date)) }))
            .sort((a, b) => a.day.localeCompare(b.day));
        const { arrears, otherFines } = groupArrears(open, currentDay, fines?.get(loan.id) ?? []);
        const pastDue = arrears[0]?.day;
        const nextDue = open.find(item => item.day >= currentDay)?.fee;
        const originalCapital = Number(loan.original_amount ?? loan.amount ?? 0);

        return {
            loan, loanFees, member, memberName, isSuspended, capitalPending: round2(capitalPending),
            paidCapital: round2(paidCapital), originalCapital, currentExpected: round2(currentExpected), currentCovered: round2(currentCovered),
            installmentsPaid, installmentsTotal: installments.length, pastDue, arrears, otherFines, nextDue, hasPayments: loanHasPayments(loan.id, loanFees),
        };
    });

    // Un socio suspendido puede tener varios préstamos. La regularización se calcula
    // una sola vez sobre TODO su capital pendiente, para no duplicar el mínimo mensual.
    const suspendedRowsByMember = new Map<string, typeof rows>();
    rows.filter(row => row.isSuspended).forEach(row => {
        const key = row.member?.id || row.loan.user_id;
        suspendedRowsByMember.set(key, [...(suspendedRowsByMember.get(key) || []), row]);
    });
    const regularizationByLoanId = new Map<string, { minimum: number; paid: number; total: number; owner: boolean }>();
    suspendedRowsByMember.forEach(memberRows => {
        const total = round2(memberRows.reduce((sum, row) => sum + row.capitalPending, 0));
        const monthsIncludingCurrent = Math.max(1, 13 - Number(currentPeriod.slice(5)));
        const minimum = round2(total / monthsIncludingCurrent);
        const paid = round2(amountPaidInPeriod(memberRows.flatMap(row => row.loanFees.filter(fee => fee.type === 'loan_capital')), currentPeriod));
        memberRows.forEach((row, index) => regularizationByLoanId.set(row.loan.id, { minimum, paid, total, owner: index === 0 }));
    });

    const finalRows = rows.map(row => {
        const regularization = regularizationByLoanId.get(row.loan.id);
        const isRegularizationOwner = !!regularization?.owner;
        const scheduled = isRegularizationOwner
            ? { expected: regularization.minimum, covered: Math.min(regularization.paid, regularization.minimum) }
            : row.isSuspended ? { expected: 0, covered: 0 }
            : { expected: row.currentExpected, covered: row.currentCovered };
        const dueAmount = Math.max(0, scheduled.expected - scheduled.covered);
        const progress = row.originalCapital > 0 ? Math.min(100, Math.max(0, (row.paidCapital / row.originalCapital) * 100)) : 0;
        const needsFollowUp = row.isSuspended || !!row.pastDue;
        return { ...row, regularization, isRegularizationOwner, scheduled, dueAmount, progress, needsFollowUp };
    }).sort((a, b) => Number(b.needsFollowUp) - Number(a.needsFollowUp) || b.capitalPending - a.capitalPending);

    const capitalActive = finalRows.reduce((sum, row) => sum + row.capitalPending, 0);
    const plannedThisMonth = finalRows.reduce((sum, row) => sum + row.scheduled.expected, 0);
    const pendingThisMonth = finalRows.reduce((sum, row) => sum + row.dueAmount, 0);
    const overdueCount = finalRows.filter(row => !!row.pastDue && !row.isSuspended).length;
    const suspendedCount = new Set(finalRows.filter(row => row.isSuspended).map(row => row.member?.id || row.loan.user_id)).size;
    return { rows: finalRows, capitalActive, plannedThisMonth, pendingThisMonth, paidThisMonth, overdueCount, suspendedCount };
}

export type LoanSummaryRow = ReturnType<typeof summarizeLoans>['rows'][number];
