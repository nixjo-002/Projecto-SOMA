import type { LoanDeletion, LoanRequestInput } from '@/app/admin/groups/[slug]/types';
import type { LoanRecord, GroupConfig, Member } from '@/app/admin/groups/[slug]/types';
import React, { useState } from 'react';
import { Plus, History as HistoryIcon, Sprout } from 'lucide-react';
import { Fee } from '@/app/admin/groups/[slug]/types';
import { useCashToolBack } from './CashTools';
import { useMobileAdminShell } from '@/components/admin/MobileAdminShell';
import { maxLoanTermForCycle } from '@/lib/loanSchedule';
import LoanChangesCard from './LoanChangesCard';
import AnnualMatrix, { CashMonthContext } from './annual/AnnualMatrix';
import LoanRequestModal from './LoanRequestModal';
import LoanHistoryModal from './LoanHistoryModal';
import { LoanRestructureModal } from './LoanRestructureModal';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import { fineDetail, type FineDetail } from '@/lib/fineDetail';
import LoanSummaryView, { loanIdOf, loanChargeTypes } from './LoanSummaryView';
import LoanRequestsInbox from './loan-requests/LoanRequestsInbox';
import LoanGoalView from './loan-suggestions/LoanGoalView';
import type { AdminLoanRequest } from '@/lib/loanRequests';

interface LoansTabProps {
    cycleYear: number;
    groupId: string;
    members: Member[];
    fees: Fee[];
    loans: LoanRecord[];
    liquidity: { totalPaid: number; totalApproved: number; availableLiquidity: number };
    groupConfig: GroupConfig;
    currentTime: Date;
    getAvatarColor: (first: string, last: string) => string;
    onSelectMember: (memberId: string) => void;
    // Handlers del hook
    handleLoanRequest: (data: LoanRequestInput) => Promise<boolean | void>;
    handleRestructureSuccess: () => void;
    loanToDelete: LoanDeletion | null;
    setLoanToDelete: (loan: LoanDeletion | null) => void;
    handleDeleteLoan: () => Promise<void>;
    // Solicitudes de los socios (docs/solicitudes-de-prestamo.md)
    loanRequests: AdminLoanRequest[];
    handleApproveLoanRequest: (request: AdminLoanRequest, form: { amount: number; termMonths: number; note: string }) => Promise<boolean>;
    handleRejectLoanRequest: (request: AdminLoanRequest, reason: string) => Promise<boolean>;
    initialView?: 'summary' | 'calendar' | 'requests';
    /** Grupo con bolsas de capital: muestra «Camino al 65 %» (docs/sugerencias-de-prestamo.md). */
    capitalBooks?: boolean;
}

const LOAN_TYPES = ['loan_capital', 'loan_interest', 'loan_payment'];

export default function LoansTab({
    members, fees, loans, liquidity, groupConfig, currentTime, cycleYear, groupId,
    getAvatarColor, onSelectMember, handleLoanRequest, handleRestructureSuccess,
    loanToDelete, setLoanToDelete, handleDeleteLoan,
    loanRequests, handleApproveLoanRequest, handleRejectLoanRequest, initialView, capitalBooks,
}: LoansTabProps) {
    const fines = React.useMemo(() => {
        const grouped = new Map<string, FineDetail[]>();
        for (const fee of fees) {
            const id = loanIdOf(fee);
            if (!id || !(loanChargeTypes.has(fee.type) || fee.type === 'fine')) continue;
            const detail = fineDetail(fee, groupConfig, currentTime, loans);
            if (detail) grouped.set(id, [...(grouped.get(id) ?? []), detail]);
        }
        return grouped;
    }, [fees, groupConfig, currentTime, loans]);
    const embedded = useMobileAdminShell();
    useCashToolBack(false, () => {}, embedded);
    const canSchedule = maxLoanTermForCycle(cycleYear, currentTime) > 0;
    const [month, selectMonth] = useState(() => {
        const now = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', timeZone: 'America/Guayaquil' }).format(currentTime);
        const [year, index] = now.split('-').map(Number);
        return year === cycleYear ? index - 1 : year < cycleYear ? 0 : 11;
    });
    const reportDate = new Date(Date.UTC(cycleYear, month, 1, 12));
    const [showRequest, setShowRequest] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [restructuringLoan, setRestructuringLoan] = useState<LoanRecord | null>(null);
    const [view, setView] = useState<'summary' | 'calendar' | 'requests' | 'goal'>(initialView ?? 'summary');
    const [changes, setChanges] = useState(0);
    const pending = changes + loanRequests.filter(request => request.status === 'pending').length;
    return (
        <>
            <div className="mx-auto max-w-5xl space-y-3 pb-6 text-[#19472D]">
                <div className="flex gap-1 rounded-2xl bg-[#E5EAE3] p-1">
                    {([['summary', 'Cartera'], ['calendar', 'Cuotas'], ['requests', 'Solicitudes']] as const).map(([id, label]) =>
                        <button key={id} aria-pressed={view === id} onClick={() => setView(id)}
                            className="min-h-11 flex-auto rounded-xl px-1 text-sm font-bold aria-pressed:bg-white aria-pressed:shadow-sm">
                            {label}{id === 'requests' && pending > 0 && <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-xs text-amber-950">{pending}</span>}
                        </button>)}
                </div>
                {view === 'summary' && <div className="flex flex-wrap gap-2 text-sm font-bold">
                    {canSchedule ? <button onClick={() => setShowRequest(true)} className="flex min-h-12 flex-auto items-center justify-center gap-2 rounded-2xl bg-[#19472D] px-3 text-white"><Plus size={18}/>Nuevo préstamo</button> :
                        <p className="flex-1 basis-44 self-center text-sm font-medium text-[#526357]">Ya no quedan meses para nuevas cuotas en {cycleYear}.</p>}
                    <button onClick={() => setShowHistory(true)} className="flex min-h-12 flex-auto items-center justify-center gap-2 rounded-2xl bg-white px-3"><HistoryIcon size={17}/>Historial</button>
                </div>}
                <div hidden={view !== 'requests'} className="empty:hidden">
                    <LoanChangesCard groupId={groupId} onChanged={handleRestructureSuccess} onCount={setChanges}/>
                </div>
                {view === 'summary' ? (
                    <LoanSummaryView groupConfig={groupConfig} fines={fines}
                        reportDate={reportDate} groupId={groupId} available={liquidity.availableLiquidity}
                        onMonth={selectMonth} month={month}
                        loans={loans}
                        fees={fees}
                        members={members}
                        currentTime={currentTime}
                        onSelectMember={onSelectMember}
                        onRestructure={setRestructuringLoan}
                        onDelete={(target) => setLoanToDelete(target)}
                    />
                ) : view === 'goal' ? (
                    <LoanGoalView groupId={groupId} />
                ) : view === 'requests' ? (
                    <LoanRequestsInbox
                        groupId={groupId}
                        requests={loanRequests}
                        groupConfig={groupConfig}
                        liquidity={liquidity}
                        currentTime={currentTime}
                        cycleYear={cycleYear}
                        members={members}
                        onApprove={handleApproveLoanRequest}
                        onReject={handleRejectLoanRequest}
                    />
                ) : (
                    <CashMonthContext.Provider value={month}><AnnualMatrix onMonthChange={selectMonth}
                        cycleYear={cycleYear}
                        members={members}
                        fees={fees}
                        chargeTypes={LOAN_TYPES}
                        conceptLabel="Préstamos"
                        groupConfig={groupConfig}
                        currentTime={currentTime}
                        loans={loans}
                        getAvatarColor={getAvatarColor}
                        onSelectMember={onSelectMember}
                        loanColoring
                        onlyWithMonthlyCharges
                    /></CashMonthContext.Provider>
                )}
                {capitalBooks && (view === 'summary' || view === 'goal') && <button className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white px-3 text-sm font-bold" onClick={() => setView(view === 'goal' ? 'summary' : 'goal')}>
                    <Sprout size={18}/>{view === 'goal' ? 'Volver a cartera' : 'Camino al 65 % de interés'}
                </button>}
            </div>

            {showRequest && <LoanRequestModal
                isOpen
                onClose={() => setShowRequest(false)}
                members={members}
                groupConfig={groupConfig}
                currentTime={currentTime}
                liquidity={liquidity}
                onSubmit={handleLoanRequest}
                cycleYear={cycleYear}
                groupId={groupId}
            />}

            <LoanHistoryModal fines={fines}
                isOpen={showHistory}
                onClose={() => setShowHistory(false)}
                loans={loans}
                fees={fees}
                members={members}
                getAvatarColor={getAvatarColor}
                onRestructure={(loan) => setRestructuringLoan(loan)}
                onDelete={(target) => setLoanToDelete(target)}
            />

            {restructuringLoan && (
                <LoanRestructureModal
                    isOpen={!!restructuringLoan}
                    onClose={() => setRestructuringLoan(null)}
                    loan={restructuringLoan}
                    cycleYear={cycleYear}
                    paidCharges={fees.filter((f) =>
                        (f.type === 'loan_payment' || f.type === 'loan_capital') &&
                        f.status === 'paid' &&
                        (f.loan_id === restructuringLoan.id || f.notes?.includes(restructuringLoan.id))
                    )}
                    onSuccess={() => {
                        handleRestructureSuccess();
                        setRestructuringLoan(null);
                    }}
                />
            )}

            <ConfirmationModal
                isOpen={!!loanToDelete}
                onClose={() => setLoanToDelete(null)}
                onConfirm={handleDeleteLoan}
                title="¿Eliminar Préstamo?"
                message={`¿Estás seguro de que deseas eliminar el préstamo de ${loanToDelete?.memberName || 'este socio'} por $${Number(loanToDelete?.amount || '0').toFixed(2)}? Esta acción no se puede deshacer.`}
                type="danger"
                confirmText="Eliminar"
            />
        </>
    );
}
