import type { GroupConfig, LoanRecord, Member, ChargeVoucher } from '@/app/admin/groups/[slug]/types';
import { roundMoney } from '@/utils/money';
import React, { useEffect, useMemo, useState } from 'react';
import type { GroupResults } from '@/lib/groupResults';
import { mobileDollars as money } from '@/lib/mobileDollars';
import ReportMonth from './ReportMonth';
import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import { AlertTriangle, BadgeDollarSign, ChevronDown, Trash2 } from 'lucide-react';
import { Fee } from '@/app/admin/groups/[slug]/types';
import { computeLoanSplit, getFineConfig } from '@/utils/financialUtils';
import { formatMemberName } from '@/lib/memberName';

type LoanMember = Pick<Member, 'id' | 'first_name' | 'last_name'> & Partial<Pick<Member, 'user_id' | 'middle_name' | 'second_last_name' | 'status'>>;

import FineDisclosure from './FineDisclosure';
import type { FineDetail } from '@/lib/fineDetail';

interface LoanSummaryViewProps {
    groupConfig?: GroupConfig;
    fines?: Map<string, FineDetail[]>;
    loans: LoanRecord[];
    fees: Fee[];
    members: LoanMember[];
    currentTime: Date;
    reportDate?: Date;
    groupId?: string;
    available?: number;
    month?: number;
    onMonth?: (index: number) => void;
    onSelectMember: (memberId: string) => void;
    onRestructure: (loan: LoanRecord) => void;
    onDelete?: (loan: { id: string; memberName: string; amount: number }) => void;
}


const round2 = (value: number) => roundMoney(value);
export const loanIdOf = (fee: Fee): string | undefined => fee.loan_id || fee.notes?.match(/Préstamo\s+([a-f0-9-]+)/)?.[1] || undefined;
export const loanChargeTypes = new Set(['loan_capital', 'loan_interest', 'loan_payment']);
const capitalChargeTypes = new Set(['loan_capital', 'loan_payment']);

/** Un préstamo con dinero cobrado no se borra (el backend lo rechaza: arrastraría los pagos); se usa Reestructurar. */
export function loanHasPayments(loanId: string, fees: Fee[]): boolean {
    return fees.some(fee => loanIdOf(fee) === loanId && (Number(fee.paid_amount || 0) > 0 || (fee.vouchers || []).length > 0));
}

const monthFormat = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'America/Guayaquil' });
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });

function ecuadorParts(date: Date) {
    const parts = dayFormat.formatToParts(date);
    const get = (type: string) => parts.find(part => part.type === type)?.value || '';
    return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')) };
}

function periodOf(date: Date) {
    const { year, month } = ecuadorParts(date);
    return `${year}-${String(month).padStart(2, '0')}`;
}

function dateKey(date: Date) {
    const { year, month, day } = ecuadorParts(date);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function displayDate(value: string) {
    return new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Guayaquil' }).format(new Date(value));
}

function netPaid(fee: Fee) {
    return Math.max(0, Number(fee.paid_amount || 0) - Number(fee.fine_amount || 0));
}

function pendingOf(fee: Fee) {
    if (fee.status === 'paid' || (fee.type === 'loan_interest' && fee.interest_waived)) return 0;
    return Math.max(0, Number(fee.amount || 0) - netPaid(fee));
}

function amountPaidInPeriod(fees: Fee[], period: string) {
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

/** Portada operativa: capital real, cobertura de la cuota vigente y seguimiento de cobros. */
export default function LoanSummaryView({ groupConfig, fines, groupId, available, month, onMonth, loans, fees, members, currentTime, reportDate = currentTime, onSelectMember, onRestructure, onDelete }: LoanSummaryViewProps) {
    const currentPeriod = periodOf(reportDate);
    const currentDay = dateKey(currentTime);

    const data = useMemo(() => summarizeLoans(loans, fees, members, currentPeriod, currentDay, fines),
        [loans, fees, members, currentPeriod, currentDay, fines]);

    const attentionCount = data.rows.filter(row => row.needsFollowUp).length;
    return <div className="space-y-3">
        <section className="rounded-3xl bg-[#19472D] px-5 py-4 text-white tabular-nums">
            {groupId && <InterestProgress groupId={groupId} fees={fees} year={Number(currentPeriod.slice(0,4))}/>}
            <dl className="mt-3 flex flex-wrap justify-between gap-2 border-t border-white/20 pt-3 text-sm">
                <div><dt>Capital por cobrar</dt><dd className="text-lg font-bold">{money(data.capitalActive)}</dd></div>
                {available !== undefined && <div><dt>Disponible para prestar</dt><dd className="text-lg font-bold">{money(available)}</dd></div>}
            </dl>
        </section>
        {onMonth && month !== undefined && <ReportMonth year={Number(currentPeriod.slice(0,4))} month={month} choose={onMonth}/>}
        <section className="overflow-hidden rounded-2xl bg-white">
            <dl className="flex flex-wrap justify-between gap-2 border-b border-[#EBEFEA] px-4 py-3 text-sm tabular-nums">
                <div><dt>{fines?.size ? 'Cobrado sin multas' : 'Cobrado en el mes'}</dt><dd className="text-xl font-bold">{money(data.paidThisMonth)}</dd></div>
                <div><dt>Cuotas por cobrar</dt><dd className="text-right text-xl font-bold text-[#8B5019]">{money(data.pendingThisMonth)}</dd></div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-1 px-4 pt-4">
                <h3 className="font-bold">Préstamos activos · {data.rows.length}</h3>
                {attentionCount > 0 && <span className="text-sm font-semibold text-amber-900">{attentionCount} por revisar</span>}
            </div>
            {data.rows.length === 0 ? <div className="py-16 text-center"><BadgeDollarSign className="mx-auto h-10 w-10 text-slate-200" /><p className="mt-3 font-bold text-slate-600">No hay préstamos activos.</p></div>
                : <div className="divide-y divide-[#DFE7DE]">{data.rows.map(row => <LoanRow groupConfig={groupConfig} fines={fines?.get(row.loan.id)} key={row.loan.id} row={row} currentPeriod={currentPeriod} onSelectMember={onSelectMember} onRestructure={onRestructure} onDelete={onDelete} />)}</div>}
        </section>
    </div>;
}

function InterestProgress({ groupId, fees, year }: { groupId: string; fees: Fee[]; year: number }) {
    const [snapshot, setSnapshot] = useState<{ fees: Fee[]; groupId: string; data?: GroupResults['loans'] }>();
    const [attempt, retry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        fetch(`/api/admin/capital/group/${encodeURIComponent(groupId)}?view=results`, { cache: 'no-store', signal: controller.signal })
            .then(async response => {
                if (!response.ok) throw new Error();
                const { loans, year: cycle }: GroupResults = await response.json();
                if (cycle !== year || !Number.isFinite(loans?.interest) || !Number.isFinite(loans?.expected)) throw new Error();
                if (!controller.signal.aborted) setSnapshot({ fees, groupId, data: loans });
            })
            .catch(() => { if (!controller.signal.aborted) setSnapshot({ fees, groupId }); });
        return () => controller.abort();
    }, [groupId, year, fees, attempt]);
    if (snapshot?.groupId !== groupId || snapshot.fees !== fees) return <p role="status">Consultando intereses…</p>;
    if (!snapshot.data) return <button className="min-h-11 text-sm font-bold" onClick={() => { setSnapshot(undefined); retry(n => n + 1); }}>No se pudieron leer los intereses · Reintentar</button>;
    const { interest, expected } = snapshot.data;
    const total = roundMoney(interest + expected);
    return <>
        <h2 className="text-sm font-bold text-[#F4D99B]">Intereses cobrados · {year}</h2>
        <p className="mt-1 break-words font-display text-3xl font-extrabold">{money(interest)}</p>
        {total > 0 && <div className="my-2 h-2 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-[#F4D99B]" style={{ width: Math.min(100, Math.max(0, 100 * interest / total)) + '%' }}/>
        </div>}
        <p className="mt-1 text-sm">{expected > 0 ? money(expected) + ' de interés por cobrar' : 'Sin intereses pendientes'}</p>
    </>;
}

function LoanRow({ groupConfig, fines, row, currentPeriod, onSelectMember, onRestructure, onDelete }: { groupConfig?: GroupConfig; fines?: FineDetail[]; row: LoanSummaryRow; currentPeriod: string; onSelectMember: (memberId: string) => void; onRestructure: (loan: LoanRecord) => void; onDelete?: LoanSummaryViewProps['onDelete'] }) {
    const state = row.isSuspended ? 'regularization' : row.pastDue ? 'overdue' : row.dueAmount > 0.009 ? 'pending' : 'current';
    const stateStyles = { regularization: 'bg-violet-50 text-violet-700', overdue: 'bg-rose-50 text-rose-600', pending: 'bg-amber-50 text-amber-700', current: 'bg-emerald-50 text-emerald-700' }[state];
    const stateLabels = { regularization: 'Regularización', overdue: 'Vencido', pending: 'Pendiente', current: 'Al día' }[state];
    const selectedMonth = monthFormat.format(new Date(currentPeriod + '-15T12:00:00Z'));
    const coverageLabel = row.isRegularizationOwner ? 'Regularización' : 'Cuota de ' + selectedMonth;
    const hasScheduledAmount = row.scheduled.expected > 0.009;
    const dueText = row.isSuspended && row.isRegularizationOwner && row.regularization
        ? `Mínimo ${currentPeriod}: ${money(row.regularization.minimum)}`
        : row.pastDue ? (row.arrears.length > 1 ? 'Desde el ' : 'Venció el ') + displayDate(row.pastDue + 'T12:00:00Z')
        : row.nextDue ? `${row.dueAmount > 0.009 ? 'Vence' : 'Próxima'}: ${displayDate(row.nextDue.due_date)}`
        : 'Sin cuotas pendientes';

    return <div className={`px-4 py-4 hover:bg-slate-50/70 ${state === 'overdue' ? 'border-l-4 border-l-rose-500' : state === 'regularization' ? 'border-l-4 border-l-violet-500' : ''}`}>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                    <GroupAvatar member={row.member} size={40} />
                    <div className="min-w-0">
                        <p className="break-words font-bold leading-tight">{row.memberName}</p>
                        <p className="mt-1 text-xs text-[#526357]">{money(row.originalCapital)} al {Number(row.loan.interest_rate || 0)} % mensual</p>
                    </div>
                </div>
                <dl className="mt-3 flex flex-wrap justify-between gap-2 text-sm tabular-nums">
                    <div><dt className="text-[#526357]">Capital pendiente</dt><dd className="font-bold">{money(row.capitalPending)}</dd></div>
                    {hasScheduledAmount && <div className="text-right"><dt className="text-[#526357]">{coverageLabel}</dt>
                        <dd className="font-bold">{money(row.scheduled.covered)} de {money(row.scheduled.expected)}</dd>
                    </div>}
                </dl>
                {hasScheduledAmount && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#E5EAE3]">
                    <div className="h-full rounded-full bg-[#287D48]" style={{ width: Math.min(100, 100 * row.scheduled.covered / row.scheduled.expected) + '%' }} />
                </div>}
                {state === 'overdue' ? (
                    <OverdueBreakdown groupConfig={groupConfig} row={row} dueText={dueText} />
                ) : (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className={`rounded-lg px-2 py-1 font-bold ${stateStyles}`}>{stateLabels}</span>
                        <span className="text-[#526357]">{dueText}</span>
                    </div>
                )}
                <FineDisclosure items={state === 'overdue' ? row.otherFines : fines} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                {row.member && <button onClick={() => onSelectMember(row.member!.id)} className="min-h-11 flex-auto rounded-xl bg-[#19472D] px-3 text-white">Cobrar</button>}
                <button title="Reestructurar préstamo" onClick={() => onRestructure(row.loan)} className="min-h-11 flex-auto rounded-xl px-2 text-[#526357]">Reestructurar</button>
                {onDelete && !row.hasPayments && <button onClick={() => onDelete({ id: row.loan.id, memberName: row.memberName, amount: row.originalCapital })}
                    className="grid size-11 place-items-center rounded-xl text-rose-700" title="Eliminar préstamo (sin pagos)" aria-label="Eliminar préstamo"><Trash2 size={18}/></button>}
            </div>
        </div>
    </div>;
}

type DueDay = { day: string; charges: Fee[]; fines: FineDetail[] };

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

function noPenaltyReason(group: DueDay, fees: Fee[], config?: GroupConfig) {
    const eligible = group.charges.filter(fee => fee.type !== 'loan_capital');
    if (!eligible.length) {
        const interest = fees.filter(fee => fee.type === 'loan_interest' && dateKey(new Date(fee.due_date)) === group.day);
        const paid = round2(interest.reduce((sum, fee) => sum + netPaid(fee), 0));
        const covered = interest.length && interest.every(fee => !fee.interest_waived && netPaid(fee) >= Number(fee.amount));
        return covered && paid > 0
            ? 'Interés pagado (' + money(paid) + '). El capital pendiente no genera multa.'
            : 'Solo queda capital pendiente. La multa se calcula sobre el interés.';
    }
    if (eligible.every(fee => getFineConfig(fee.type, fee.rules_config ?? config).fineType === 'none')) {
        return 'Esta cuota se registró con las multas desactivadas.';
    }
    return null;
}

function OverdueBreakdown({ groupConfig, row, dueText }: { groupConfig?: GroupConfig; row: LoanSummaryRow; dueText: string }) {
    const total = round2(row.arrears.reduce((sum, group) => sum + group.total, 0));
    const penalty = round2(row.arrears.reduce((sum, group) => sum + group.penalty, 0));
    const multiple = row.arrears.length > 1;
    const label = multiple && row.arrears.every(group => group.charges.length)
        ? row.arrears.length + ' cuotas vencidas' : 'Vencido';
    return <details className="group/arrears mt-3 text-sm tabular-nums">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-rose-800">
            <AlertTriangle size={17} className="shrink-0" />
            <span className="min-w-0 flex-1">
                <strong className="block">{label} · {money(total)}</strong>
                <span className="block text-xs">{dueText}</span>
                {penalty > 0 && <span className="block text-xs">Incluye {money(penalty)} de multa</span>}
            </span>
            <ChevronDown size={18} className="shrink-0 group-open/arrears:rotate-180" />
        </summary>
        <div className="divide-y divide-[#DFE7DE] px-1 text-[#526357]">
            {row.arrears.map(group => <div key={group.day} className="space-y-2 py-3">
                {multiple && <div className="flex justify-between gap-2 font-bold text-[#19472D]">
                    <span>{displayDate(group.day + 'T12:00:00Z')}</span><span>{money(group.total)}</span>
                </div>}
                {group.charges.map(fee => <div key={fee.id} className="flex justify-between gap-2">
                    <span>{fee.type === 'loan_capital' ? 'Capital' : fee.type === 'loan_interest' ? 'Interés' : 'Cuota de préstamo'}
                        {netPaid(fee) > 0 && <span className="block text-xs">Abonó {money(netPaid(fee))} de {money(Number(fee.amount))}</span>}
                    </span>
                    <strong className="text-[#19472D]">{money(pendingOf(fee))}</strong>
                </div>)}
                {group.penalty === 0 && <p className="text-xs leading-relaxed">
                    <strong>Sin multa pendiente. </strong>{noPenaltyReason(group, row.loanFees, groupConfig)}
                </p>}
                {group.fines.map(fine => <div key={fine.id}>
                    <div className="flex justify-between gap-2 text-amber-900">
                        <span>{fine.registered ? 'Multa registrada' : 'Multa pendiente'}</span>
                        <strong>{money(fine.pending)}</strong>
                    </div>
                    {fine.steps.map(step => <p key={step.label} className="text-xs">{step.label} · {step.formula} = {money(step.amount)}</p>)}
                    {fine.paid > 0 && <p className="text-xs">Multa ya pagada · {money(fine.paid)}</p>}
                </div>)}
            </div>)}
            <div className="flex justify-between gap-2 py-2 font-bold text-[#19472D]">
                <span>Total vencido</span><span>{money(total)}</span>
            </div>
        </div>
    </details>;
}

function summarizeLoans(loans: LoanRecord[], fees: Fee[], members: LoanMember[], currentPeriod: string, currentDay: string, fines?: Map<string, FineDetail[]>) {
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

type LoanSummaryRow = ReturnType<typeof summarizeLoans>['rows'][number];
