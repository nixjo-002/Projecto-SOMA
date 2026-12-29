import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import React, { useState } from 'react';
import { CheckCircle2, XCircle, Inbox, Clock, AlertTriangle } from 'lucide-react';
import { formatMemberName } from '@/lib/memberName';
import { AdminLoanRequest, LoanGroupConfig, ecShortDate, monthsLabel } from '@/lib/loanRequests';
import ApproveLoanRequestModal from './ApproveLoanRequestModal';
import RejectLoanRequestModal from './RejectLoanRequestModal';
import LoanRequestsHistory from './LoanRequestsHistory';

interface Props {
    groupId?: string;
    requests: AdminLoanRequest[];
    groupConfig: LoanGroupConfig;
    liquidity: { availableLiquidity: number };
    currentTime: Date;
    cycleYear?: number;
    members: import('@/app/admin/groups/[slug]/types').Member[];
    onApprove: (request: AdminLoanRequest, form: { amount: number; termMonths: number; note: string }) => Promise<boolean>;
    onReject: (request: AdminLoanRequest, reason: string) => Promise<boolean>;
}


const money = (n: number | null) => `$${(Number(n) || 0).toFixed(2)}`;

// Bandeja de solicitudes de préstamo (Caja → Préstamos → Solicitudes): primero las
// pendientes, con aprobar/rechazar; debajo el historial completo (LoanRequestsHistory).
export default function LoanRequestsInbox({ groupId, requests, groupConfig, liquidity, currentTime, cycleYear, members, onApprove, onReject }: Props) {
    const [approving, setApproving] = useState<AdminLoanRequest | null>(null);
    const [rejecting, setRejecting] = useState<AdminLoanRequest | null>(null);
    const pending = requests.filter((r) => r.status === 'pending');



    return (
        <div className="space-y-6">
            <section>
                {pending.length > 0 && <h3 className="mb-3 text-base font-bold text-[#19472D]">Por revisar ({pending.length})</h3>}
                {pending.length === 0 ? (
                    <div className="px-3 py-6 text-center">
                        <Inbox className="mx-auto mb-3 h-11 w-11 text-[#287D48]" />
                        <p className="text-base font-bold text-[#19472D]">No hay solicitudes pendientes.</p>
                        <p className="mt-1 text-sm text-[#526357]">Los socios piden préstamos desde su Resumen.</p>
                    </div>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                        {pending.map((r) => {
                            const inactive = r.member_status === 'suspended' || r.member_status === 'settled';
                            return (
                                <article key={r.id} className="rounded-2xl bg-white p-4">
                                    <div className="flex items-start gap-3">
                                        <GroupAvatar member={members.find(m => m.id === r.user_id) ?? r} size={40} />
                                        <div className="min-w-0 flex-1">
                                            <p className="break-words font-bold capitalize text-slate-800">{formatMemberName(r).toLowerCase()}</p>
                                            <p className="flex items-center gap-1 text-xs font-medium text-[#526357]"><Clock className="h-3 w-3" /> {ecShortDate(r.created_at)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-lg font-black text-slate-900">{money(r.amount)}</p>
                                            <p className="text-xs font-medium text-[#526357]">a {monthsLabel(r.term_months)}</p>
                                        </div>
                                    </div>
                                    {r.reason && <p className="mt-3 border-l-2 border-[#C9A24A] pl-3 text-sm text-[#526357]">“{r.reason}”</p>}
                                    {inactive && (
                                        <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-rose-600">
                                            <AlertTriangle className="h-3.5 w-3.5" /> El socio está suspendido: no se puede aprobar.
                                        </p>
                                    )}
                                    <div className="mt-4 flex gap-2">
                                        <button onClick={() => setRejecting(r)} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 min-h-11 py-2 text-sm font-bold text-rose-700 hover:bg-rose-50">
                                            <XCircle className="h-4 w-4" /> Rechazar
                                        </button>
                                        <button onClick={() => setApproving(r)} disabled={inactive} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl min-h-11 bg-[#19472D] py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40">
                                            <CheckCircle2 className="h-4 w-4" /> Revisar y aprobar
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {groupId && (
                <LoanRequestsHistory
                    groupId={groupId}
                    cycleYear={cycleYear ?? currentTime.getFullYear()}
                    refreshKey={requests.map((r) => `${r.id}:${r.status}`).join(',')}
                />
            )}

            {approving && <ApproveLoanRequestModal
                key={approving.id}
                request={approving}
                onClose={() => setApproving(null)}
                groupConfig={groupConfig}
                liquidity={liquidity}
                currentTime={currentTime}
                cycleYear={cycleYear}
                onApprove={onApprove}
            />}
            {rejecting && <RejectLoanRequestModal key={rejecting.id} request={rejecting} onClose={() => setRejecting(null)} onReject={onReject} />}
        </div>
    );
}
