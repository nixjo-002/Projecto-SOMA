import {dateKey, periodOf, netPaid, pendingOf, round2, summarizeLoans, type DueDay, type LoanMember, type LoanSummaryRow} from '@/lib/loanPortfolio';
export {loanIdOf, loanChargeTypes, loanHasPayments} from '@/lib/loanPortfolio';
import type { LoanRecord } from '@/app/admin/groups/[slug]/types';
import React, { useEffect, useMemo, useState } from 'react';
import type { GroupResults } from '@/lib/groupResults';
import { mobileDollars as money } from '@/lib/mobileDollars';
import ReportMonth from './ReportMonth';
import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import { AlertTriangle, BadgeDollarSign, ChevronDown, Trash2 } from 'lucide-react';
import { Fee } from '@/app/admin/groups/[slug]/types';

import FineDisclosure from './FineDisclosure';
import type { FineDetail } from '@/lib/fineDetail';

interface LoanSummaryViewProps {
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


const monthFormat = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'America/Guayaquil' });
function displayDate(value: string) {
    return new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Guayaquil' }).format(new Date(value));
}

/** Portada operativa: capital real, cobertura de la cuota vigente y seguimiento de cobros. */
export default function LoanSummaryView({ fines, groupId, available, month, onMonth, loans, fees, members, currentTime, reportDate = currentTime, onSelectMember, onRestructure, onDelete }: LoanSummaryViewProps) {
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
                : <div className="divide-y divide-[#DFE7DE]">{data.rows.map(row => <LoanRow fines={fines?.get(row.loan.id)} key={row.loan.id} row={row} currentPeriod={currentPeriod} onSelectMember={onSelectMember} onRestructure={onRestructure} onDelete={onDelete} />)}</div>}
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
    const total = round2(interest + expected);
    return <>
        <h2 className="text-sm font-bold text-[#F4D99B]">Intereses cobrados · {year}</h2>
        <p className="mt-1 break-words font-display text-3xl font-extrabold">{money(interest)}</p>
        {total > 0 && <div className="my-2 h-2 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-[#F4D99B]" style={{ width: Math.min(100, Math.max(0, 100 * interest / total)) + '%' }}/>
        </div>}
        <p className="mt-1 text-sm">{expected > 0 ? money(expected) + ' de interés por cobrar' : 'Sin intereses pendientes'}</p>
    </>;
}

function LoanRow({ fines, row, currentPeriod, onSelectMember, onRestructure, onDelete }: { fines?: FineDetail[]; row: LoanSummaryRow; currentPeriod: string; onSelectMember: (memberId: string) => void; onRestructure: (loan: LoanRecord) => void; onDelete?: LoanSummaryViewProps['onDelete'] }) {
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
                    <OverdueBreakdown row={row} dueText={dueText} />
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

function noPenaltyReason(group: DueDay, fees: Fee[]) {
    const eligible = group.charges.filter(fee => fee.type !== 'loan_capital');
    if (!eligible.length) {
        const interest = fees.filter(fee => fee.type === 'loan_interest' && dateKey(new Date(fee.due_date)) === group.day);
        const paid = round2(interest.reduce((sum, fee) => sum + netPaid(fee), 0));
        const covered = interest.length && interest.every(fee => !fee.interest_waived && netPaid(fee) >= Number(fee.amount));
        return covered && paid > 0
            ? 'Interés pagado (' + money(paid) + '). El capital pendiente no genera multa.'
            : 'Solo queda capital pendiente. La multa se calcula sobre el interés.';
    }
    return null;
}

function OverdueBreakdown({ row, dueText }: { row: LoanSummaryRow; dueText: string }) {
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
                    <strong>Sin multa pendiente. </strong>{noPenaltyReason(group, row.loanFees)}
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
