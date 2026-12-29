import { mobileDollars as money } from '@/lib/mobileDollars';
import { monthsLabel } from '@/lib/loanRequests';
import { CashStep } from '@/components/ui/CashStep';
import type { LoanRecord, Member, Fee } from '@/app/admin/groups/[slug]/types';
import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import React, { useMemo } from 'react';
import { ChevronDown, Banknote, XCircle, CheckCircle2, Clock, TrendingUp, RefreshCw, Trash2, Calendar, History as HistoryIcon } from 'lucide-react';
import { computeLoanSplit } from '@/utils/financialUtils';
import { formatMemberName } from '@/lib/memberName';
import { fromCents, toCents } from '@/utils/money';
import { loanChargeTypes, loanIdOf, loanHasPayments } from './LoanSummaryView';

import FineDisclosure from './FineDisclosure';
import type { FineDetail } from '@/lib/fineDetail';

interface LoanHistoryModalProps {
    fines?: Map<string, FineDetail[]>;
    isOpen: boolean;
    onClose: () => void;
    loans: LoanRecord[];
    fees: Fee[];
    members: Member[];
    getAvatarColor: (first: string, last: string) => string;
    onRestructure: (loan: LoanRecord) => void;
    onDelete: (loan: { id: string; memberName: string; amount: number }) => void;
}

export function historyAmounts(loan: LoanRecord, charges: Fee[]) {
    const periods = new Map<string, boolean>();
    let total = 0;
    for (const charge of charges) {
        total += toCents(charge.amount);
        periods.set(charge.period, periods.get(charge.period) !== false &&
            (charge.status === 'paid' || (charge.type === 'loan_interest' && charge.interest_waived === true)));
    }
    // Un plan antiguo sin cargos conserva la estimación con el interés mensual en centavos.
    if (!charges.length) {
        total = toCents(loan.amount) + loan.term_months * toCents(computeLoanSplit(loan).interestPerMonth);
    }
    return { total: fromCents(total), paidCount: [...periods.values()].filter(Boolean).length };
}

export default function LoanHistoryModal({ fines, isOpen, onClose, loans, fees, members, onRestructure, onDelete }: LoanHistoryModalProps) {
    const { sortedLoans, details } = useMemo(() => {
        const statusOrder: Record<string, number> = { active: 0, approved: 1, pending: 2, paid: 3, rejected: 4 };
        const byLoan = new Map<string, Fee[]>();
        for (const fee of fees) {
            const id = loanIdOf(fee);
            if (!id || !loanChargeTypes.has(fee.type)) continue;
            if (!byLoan.has(id)) byLoan.set(id, []);
            byLoan.get(id)!.push(fee);
        }
        const details = new Map(loans.map(loan => [loan.id, historyAmounts(loan, byLoan.get(loan.id) ?? [])]));
        const sortedLoans = [...loans].sort((a, b) => {
            const orderA = statusOrder[a.status] ?? 99;
            const orderB = statusOrder[b.status] ?? 99;
            if (orderA !== orderB) return orderA - orderB;
            const paidA = details.get(a.id)!.paidCount;
            const paidB = details.get(b.id)!.paidCount;
            const pendingA = (a.term_months || 0) - paidA;
            const pendingB = (b.term_months || 0) - paidB;
            if (pendingA !== pendingB) return pendingB - pendingA;
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
        return { sortedLoans, details };
    }, [loans, fees]);

    if (!isOpen) return null;

    const activeGroup = sortedLoans.filter(l => l.status === 'active' || l.status === 'approved');
    const pendingGroup = sortedLoans.filter(l => l.status === 'pending');
    const finishedGroup = sortedLoans.filter(l => !['active', 'approved', 'pending'].includes(l.status));

    const renderLoanCard = (loan: LoanRecord, isActive: boolean) => {
        const member = members.find(m => (m.user_id || m.id) === loan.user_id);

        const amount = Number(loan.amount);
        const rate = Number(loan.interest_rate);
        const term = loan.term_months;
        const { total, paidCount } = details.get(loan.id)!;
        const progress = term > 0 ? Math.min((paidCount / term) * 100, 100) : 0;
        const hasPayments = loanHasPayments(loan.id, fees);

        return (
            <article key={loan.id} className="py-3 text-[#19472D] tabular-nums">
                <details className="group/record">
                    <summary className="flex cursor-pointer list-none items-center gap-2">
                        <GroupAvatar member={member} size={38} />
                        <span className="min-w-0 flex-1">
                            <strong className="block break-words text-sm">{member ? formatMemberName(member) : 'Desconocido'}</strong>
                            <span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-[#526357]">
                                <Calendar size={13} />
                                {new Date(loan.created_at.length === 10 ? loan.created_at + 'T12:00:00Z' : loan.created_at).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Guayaquil' })}
                            </span>
                        </span>
                        <span className="flex flex-col items-end gap-1">
                            <strong>{money(amount)}</strong>
                            <StatusBadge status={loan.status} />
                        </span>
                        <ChevronDown size={16} className="shrink-0 group-open/record:rotate-180" />
                    </summary>
                    <dl className="mt-4 flex flex-wrap justify-between gap-3 text-sm">
                        <div><dt className="text-[#526357]">Tasa mensual</dt><dd className="font-bold">{rate}%</dd></div>
                        <div><dt className="text-[#526357]">Plazo</dt><dd className="font-bold">{monthsLabel(term)}</dd></div>
                        <div><dt className="text-[#526357]">{fines?.has(loan.id) ? 'Total sin multas' : 'Total'}</dt><dd className="font-bold">{money(total)}</dd></div>
                    </dl>
                    {(isActive || !hasPayments) && <div className="mt-2 flex flex-wrap justify-end gap-3 text-sm font-semibold">
                        {isActive && <button onClick={() => onRestructure(loan)} className="flex min-h-11 items-center gap-2" aria-label="Reestructurar préstamo">
                            <RefreshCw size={16} /> Reestructurar
                        </button>}
                        {!hasPayments && <button onClick={() => onDelete({ id: loan.id, memberName: member ? formatMemberName(member) : 'Desconocido', amount })}
                            className="flex min-h-11 items-center gap-2 text-rose-800" aria-label="Eliminar préstamo">
                            <Trash2 size={16} /> Eliminar
                        </button>}
                    </div>}
                </details>
                {isActive && term > 0 && <div className="mt-2 flex items-center gap-3 text-xs text-[#526357]">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5EAE3]">
                        <div className="h-full rounded-full bg-[#287D48]" style={{ width: progress + '%' }} />
                    </div>
                    {term === 1 ? (paidCount ? 'Cuota pagada' : 'Cuota pendiente') : paidCount + ' de ' + term + ' cuotas pagadas'}
                </div>}
                <FineDisclosure items={fines?.get(loan.id)} />
            </article>
        );
    };

    return (
        <div data-cash-screen className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4" onClick={onClose}>
            <CashStep onBack={onClose} />
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 flex h-[100dvh] w-full max-w-3xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-3xl" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-4 sm:px-6 sm:py-5">
                    <div className="min-w-0">
                        <h2 className="text-lg font-bold text-[#19472D] flex items-center gap-3">
                            <div className="p-2 bg-slate-100 rounded-xl">
                                <HistoryIcon className="w-5 h-5 text-slate-600" />
                            </div>
                            Historial de Préstamos
                        </h2>
                        <p className="text-sm text-[#526357] mt-1 ml-12">{sortedLoans.length} préstamo{sortedLoans.length !== 1 ? 's' : ''} registrado{sortedLoans.length !== 1 ? 's' : ''}</p>
                    </div>
                    <button data-cash-exit onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-slate-100">
                        <XCircle className="w-6 h-6 text-slate-400" />
                    </button>
                </div>

                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
                    {sortedLoans.length === 0 ? (
                        <div className="text-center py-16">
                            <Banknote className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                            <p className="text-slate-400 font-bold">No hay préstamos registrados</p>
                        </div>
                    ) : (
                        <>
                            {activeGroup.length > 0 && <section>
                                <h3 className="font-bold text-[#19472D]">En curso · {activeGroup.length}</h3>
                                <div className="divide-y divide-slate-200">{activeGroup.map(loan => renderLoanCard(loan, true))}</div>
                            </section>}
                            {pendingGroup.length > 0 && <section>
                                <h3 className="font-bold text-[#19472D]">Pendientes · {pendingGroup.length}</h3>
                                <div className="divide-y divide-slate-200">{pendingGroup.map(loan => renderLoanCard(loan, false))}</div>
                            </section>}
                            {finishedGroup.length > 0 && <section>
                                <h3 className="font-bold text-[#19472D]">Finalizados · {finishedGroup.length}</h3>
                                <div className="divide-y divide-slate-200">{finishedGroup.map(loan => renderLoanCard(loan, false))}</div>
                            </section>}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

function StatusBadge({ status }: { status: string }) {
    const configs: Record<string, { label: string, color: string, icon: import('lucide-react').LucideIcon }> = {
        pending: { label: 'Pendiente', color: 'bg-amber-50 text-amber-700 border-amber-100', icon: Clock },
        approved: { label: 'Aprobado', color: 'bg-indigo-50 text-indigo-700 border-indigo-100', icon: CheckCircle2 },
        active: { label: 'Activo', color: 'text-emerald-800', icon: TrendingUp },
        paid: { label: 'Pagado', color: 'text-emerald-800', icon: CheckCircle2 },
        rejected: { label: 'Rechazado', color: 'bg-rose-50 text-rose-700 border-rose-100', icon: XCircle },
    };
    const config = configs[status] || configs.pending;
    const Icon = config.icon;
    return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${config.color}`}>
            <Icon className="w-3.5 h-3.5" />
            {config.label}
        </span>
    );
}
