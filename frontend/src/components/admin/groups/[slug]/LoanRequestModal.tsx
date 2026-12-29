import { CashStep } from '@/components/ui/CashStep';
import { cashField, cashNumber } from './cashFields';
import type { LoanRequestInput, Member, GroupConfig } from '@/app/admin/groups/[slug]/types';
import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import { buildLoanSchedule, maxLoanTermForCycle, periodShortLabel } from '@/lib/loanSchedule';
import FundingPreview from '@/components/capital/FundingPreview';
import React, { useState, useMemo } from 'react';
import { Banknote, Search, ChevronRight, XCircle, TrendingUp, Info, ArrowLeft, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import { formatMemberName } from '@/lib/memberName';
import { useNow } from '@/context/TimeContext';

interface LoanRequestModalProps {
    isOpen: boolean;
    onClose: () => void;
    members: Member[];
    groupConfig: GroupConfig;
    currentTime: Date;
    liquidity: { totalPaid: number; totalApproved: number; availableLiquidity: number };
    onSubmit: (data: LoanRequestInput) => Promise<boolean | void>;
    cycleYear?: number;
    /** Grupos 2027+: con el grupo se muestra de qué bolsas sale el préstamo (FundingPreview). */
    groupId?: string;
}

// Extraído de LoansTab (Request Modal). Formulario auto-contenido para solicitar un
// préstamo: selección de socio → monto/plazo → simulación → confirmación (con aviso si
// supera la liquidez disponible). onSubmit === handleLoanRequest del hook.
export default function LoanRequestModal({ isOpen, onClose, members, groupConfig, currentTime, liquidity, onSubmit, cycleYear, groupId }: LoanRequestModalProps) {
    const now = useNow();
    const [requestData, setRequestData] = useState({ userId: '', amount: '', termMonths: '1' });
    const [memberSearch, setMemberSearch] = useState('');
    const [showLiquidityConfirm, setShowLiquidityConfirm] = useState(false);
    const [pendingLoanData, setPendingLoanData] = useState<LoanRequestInput | null>(null);



    const getMemberShortName = (member: Member | undefined) => {
        if (!member) return '??';
        return formatMemberName(member);
    };

    const filteredMembersForDropdown = useMemo(() => {
        const normalize = (str: string) => str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
        const search = normalize(memberSearch);
        return members.filter(m => {
            const full = normalize(`${m.first_name || ''} ${m.last_name || ''} ${m.middle_name || ''} ${m.second_last_name || ''}`);
            const cedula = (m.cedula || '').toLowerCase();
            return full.includes(search) || cedula.includes(search);
        }).sort((a, b) => {
            const nameA = `${a.last_name} ${a.first_name}`.toLowerCase();
            const nameB = `${b.last_name} ${b.first_name}`.toLowerCase();
            return nameA.localeCompare(nameB);
        });
    }, [members, memberSearch]);

    const reset = () => { setRequestData({ userId: '', amount: '', termMonths: '1' }); setMemberSearch(''); };

    const backToMembers = () => setRequestData({ userId: '', amount: '', termMonths: '1' });

    const onSubmitRequest = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!requestData.userId || !requestData.amount) {
            toast.error('Por favor completa los campos obligatorios');
            return;
        }
        const amountNum = parseFloat(requestData.amount);
        const maxAmount = Number(groupConfig.loans?.maxAmount || 0);
        if (maxAmount > 0 && amountNum > maxAmount) {
            toast.error(`El máximo por préstamo es $${maxAmount.toFixed(2)}`);
            return;
        }
        const data = {
            ...requestData,
            amount: amountNum,
            termMonths: parseInt(requestData.termMonths),
            interestRate: parseFloat(String(groupConfig.loans?.interestRate || '0')),
            simulatedDate: now().toISOString(),
        };
        if (amountNum > liquidity.availableLiquidity) {
            setPendingLoanData(data);
            setShowLiquidityConfirm(true);
            return;
        }
        if (await onSubmit(data) === false) return;
        reset();
        onClose();
    };

    const confirmLiquidityLoan = async () => {
        if (!pendingLoanData) return;
        if (await onSubmit(pendingLoanData) === false) return;
        setShowLiquidityConfirm(false);
        setPendingLoanData(null);
        reset();
        onClose();
    };

    if (!isOpen) return null;

    const rate = Number(groupConfig.loans?.interestRate || 0);
    const amountN = Number(requestData.amount);
    const termN = Number(requestData.termMonths);
    // Mismo plan que generará el backend (capital en centavos, la última cuota absorbe el
    // redondeo) y mismo tope de plazo (el grupo cierra en diciembre): lib/loanSchedule.ts.
    const money = (value: number) => value.toFixed(2);
    const maxTerm = maxLoanTermForCycle(cycleYear, currentTime);
    const termTooLong = termN > maxTerm;
    const validTerm = Number.isInteger(termN) && termN > 0 && !termTooLong;
    const schedule = buildLoanSchedule({ amount: amountN, ratePercent: rate, termMonths: validTerm ? termN : 0, from: currentTime });

    return (
        <>
            <div data-cash-screen className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-0 backdrop-blur-sm transition-all sm:p-4" onClick={onClose}>
                <CashStep onBack={requestData.userId ? backToMembers : onClose} />
                <div
                    className={`animate-in fade-in slide-in-from-bottom-4 duration-300 m-auto flex h-dvh w-full flex-col overflow-hidden bg-white shadow-2xl transition-all sm:h-[min(650px,90dvh)] sm:rounded-3xl ${requestData.userId ? 'max-w-5xl' : 'max-w-lg'}`}
                    onClick={e => e.stopPropagation()}
                >
                    {/* Header */}
                    <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-4 py-4 sm:px-8 sm:py-5">
                        <div className="flex items-center gap-4">
                            {requestData.userId && (
                                <button
                                    data-cash-exit onClick={backToMembers}
                                    className="p-2 hover:bg-slate-50 rounded-xl transition-all text-slate-400 hover:text-slate-600 border border-transparent hover:border-slate-200"
                                >
                                    <ArrowLeft className="w-5 h-5" />
                                </button>
                            )}
                            <div>
                                <h3 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-3">
                                    <div className="p-2 bg-emerald-50 rounded-lg">
                                        <Banknote className="w-6 h-6 text-emerald-600" />
                                    </div>
                                    {requestData.userId ? 'Nuevo préstamo' : 'Nuevo préstamo'}
                                </h3>
                                <p className="text-sm text-slate-500 font-medium mt-1 ml-1">
                                    {requestData.userId
                                        ? `Para ${getMemberShortName(members.find(m => m.id === requestData.userId))}`
                                        : 'Selecciona un socio para comenzar'}
                                </p>
                            </div>
                        </div>
                        <button data-cash-exit onClick={onClose} className="p-2 hover:bg-slate-50 rounded-full transition-all text-slate-400 hover:text-slate-600">
                            <XCircle className="w-6 h-6" />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto bg-slate-50/50">
                        {!requestData.userId ? (
                            <div className="max-w-lg mx-auto w-full h-full flex flex-col transition-all">
                                <div className="p-6 sticky top-0 backdrop-blur z-10 transition-all">
                                    <div className="relative group w-full transition-all">
                                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-emerald-500 transition-colors" />
                                        <input
                                            type="text"
                                            placeholder="Buscar socio..."
                                            value={memberSearch}
                                            onChange={(e) => setMemberSearch(e.target.value)}
                                            autoFocus
                                            aria-label="Buscar socio"
                                            className={`${cashField} w-full pl-14 pr-4`}
                                        />
                                    </div>
                                </div>
                                <div className="flex-1 overflow-y-auto px-2 pb-6 space-y-1 transition-all">
                                    {filteredMembersForDropdown.map(member => (
                                        <button
                                            key={member.id}
                                            onClick={() => setRequestData({ ...requestData, userId: member.id })}
                                            className="w-full px-4 py-3 flex items-center gap-4 hover:bg-slate-50 rounded-xl transition-all text-left group border border-transparent hover:border-slate-200"
                                        >
                                            <GroupAvatar member={member} size={40} />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-base font-bold text-slate-700 group-hover:text-slate-900 transition-colors capitalize">
                                                    {formatMemberName(member)}
                                                </p>
                                            </div>
                                            <div className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 group-hover:text-emerald-500 group-hover:bg-emerald-50 transition-all opacity-0 group-hover:opacity-100 translate-x-2 group-hover:translate-x-0">
                                                <ChevronRight className="w-5 h-5" />
                                            </div>
                                        </button>
                                    ))}
                                </div>
                                {filteredMembersForDropdown.length === 0 && (
                                    <div className="py-20 text-center">
                                        <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                                            <Search className="w-10 h-10 text-slate-300" />
                                        </div>
                                        <p className="text-slate-600 font-bold text-xl mb-2">No se encontraron socios</p>
                                        <p className="text-slate-400">Intenta buscar con otro nombre o apellido</p>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="grid min-h-full grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-12 lg:gap-6">
                                <div className="lg:col-span-5 space-y-6">
                                    <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
                                        <div className="flex justify-between items-center mb-3">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Liquidez Disponible</span>
                                            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">Fondos</span>
                                        </div>
                                        <div className="flex items-baseline gap-1">
                                            <span className="text-2xl font-black text-emerald-700 tracking-tight">${liquidity.availableLiquidity.toFixed(2)}</span>
                                            <span className="text-xs font-bold text-slate-400">USD</span>
                                        </div>
                                        <div className="mt-3 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                            <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${liquidity.availableLiquidity > 0 ? Math.min(100, (amountN / liquidity.availableLiquidity) * 100) : 0}%` }}></div>
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-6">
                                        <div>
                                            <label className="text-sm font-semibold text-[#344C3A] mb-2 block">Monto Solicitado</label>
                                            <div className="relative group">
                                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-black text-xl group-focus-within:text-emerald-500 transition-colors">$</div>
                                                <input
                                                    type="number"
                                                    required
                                                    placeholder="0.00"
                                                    step="0.01"
                                                    value={requestData.amount}
                                                    onChange={(e) => setRequestData({ ...requestData, amount: e.target.value })}
                                                    autoFocus
                                                    aria-label="Monto solicitado en dólares" inputMode="decimal"
                                                    className={`${cashNumber} w-full pl-10 pr-4`}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <div className="flex justify-between items-center mb-2">
                                                <label className="text-sm font-semibold text-[#344C3A] block">Plazo (Meses)</label>
                                                <span className="text-[10px] font-bold text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                                                    {rate.toFixed(1)}% Mensual
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-4 gap-2 mb-3">
                                                {[1, 2, 3, 6].map(months => (
                                                    <button
                                                        key={months}
                                                        disabled={months > maxTerm}
                                                        type="button"
                                                        onClick={() => setRequestData({ ...requestData, termMonths: months.toString() })}
                                                        className={`py-2 rounded-lg border font-black text-sm transition-all disabled:cursor-not-allowed disabled:opacity-40 ${termN === months
                                                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-200'
                                                            : 'bg-white border-slate-200 text-slate-500 hover:border-indigo-300 hover:text-indigo-600'}`}
                                                    >
                                                        {months}m
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="relative">
                                                <input
                                                    type="number"
                                                    placeholder="Otro..."
                                                    min="1"
                                                    value={requestData.termMonths}
                                                    onChange={(e) => setRequestData({ ...requestData, termMonths: e.target.value })}
                                                    aria-label="Plazo en meses" aria-invalid={!validTerm} inputMode="numeric"
                                                    className={`${cashNumber} w-full px-4 text-center`}
                                                />
                                            </div>
                                            {termTooLong && (
                                                <p className="mt-2 text-xs font-bold text-rose-600">
                                                    {maxTerm > 0
                                                        ? `El grupo cierra en diciembre de ${cycleYear}: el plazo máximo hoy es ${maxTerm} ${maxTerm === 1 ? 'mes' : 'meses'}.`
                                                        : `El grupo cierra en diciembre de ${cycleYear}: ya no quedan meses para cobrar cuotas.`}
                                                </p>
                                            )}
                                            {groupId && validTerm && (
                                                <div className="mt-4">
                                                    <FundingPreview groupId={groupId} amount={amountN} interestTotal={schedule.totalInterest} />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="lg:col-span-7 min-w-0 flex flex-col">
                                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full min-h-0">
                                        <div className="px-3 py-4 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-10">
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 bg-slate-100 rounded-md">
                                                    <TrendingUp className="w-4 h-4 text-slate-700" />
                                                </div>
                                                <div>
                                                    <h4 className="font-black text-slate-800 text-sm">Plan de pagos</h4>
                                                    <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Ciclo {cycleYear}</p>
                                                </div>
                                            </div>
                                            {amountN > 0 && validTerm && (
                                                <div className="text-right">
                                                    <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Primera cuota</p>
                                                    <p className="text-lg font-black text-emerald-600">
                                                        ${money(schedule.monthly)}
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {amountN > 0 && validTerm ? (
                                            <div className="min-w-0 overflow-x-auto">
                                                <table className="w-full text-left border-collapse whitespace-nowrap tabular-nums [overflow-wrap:normal]">
                                                    <thead className="sticky top-0 bg-slate-50 shadow-sm z-[5]">
                                                        <tr className="text-xs font-bold text-[#526357] border-y border-slate-100">
                                                            <th className="px-2 py-3 sm:px-4">Mes</th>
                                                            <th className="px-2 py-3 sm:px-4 text-right">Capital</th>
                                                            <th className="px-2 py-3 sm:px-4 text-right">Interés</th>
                                                            <th className="px-2 py-3 sm:px-4 text-right">Total</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-50 text-xs">
                                                        {schedule.rows.map((row) => (
                                                            <tr key={row.n} className="hover:bg-slate-50 transition-colors">
                                                                <td className="px-2 py-3 sm:px-4 font-bold text-slate-700">{periodShortLabel(row.period).split(' ')[0]}</td>
                                                                <td className="px-2 py-3 sm:px-4 font-medium text-slate-700 text-right">${money(row.capital)}</td>
                                                                <td className="px-2 py-3 sm:px-4 font-medium text-slate-700 text-right">${money(row.interest)}</td>
                                                                <td className="px-2 py-3 sm:px-4 font-black text-slate-900 text-right">${money(row.total)}</td>
                                                            </tr>
                                                        ))}
                                                        <tr className="bg-slate-50 font-black text-slate-800 border-t-2 border-slate-100">
                                                            <td className="px-2 py-3 sm:px-4">Total</td>
                                                            <td className="px-2 py-3 sm:px-4 text-right">${amountN.toFixed(2)}</td>
                                                            <td className="px-2 py-3 sm:px-4 text-right text-emerald-600">+${money(schedule.totalInterest)}</td>
                                                            <td className="px-2 py-3 sm:px-4 text-right text-sm">${money(schedule.total)}</td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8">
                                                <TrendingUp className="w-12 h-12 mb-4 text-slate-200" />
                                                <p className="font-bold text-sm">Ingresa un monto y plazo para ver la proyección</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div data-cash-exit={requestData.userId ? undefined : true} className="px-3 py-3 sm:px-8 border-t border-slate-100 bg-white flex justify-between items-center shrink-0 z-20">
                        <div className="hidden sm:flex items-center gap-3 text-slate-400">
                            <Info className="w-4 h-4" />
                            <p className="text-[10px] font-bold uppercase tracking-wider max-w-lg hidden sm:block">* Revisa los detalles antes de confirmar</p>
                        </div>
                        <div className="flex w-full sm:w-auto gap-2">
                            <button data-cash-exit
                                type="button"
                                onClick={onClose}
                                className="px-3 py-3 whitespace-nowrap text-sm font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-xl transition-all tracking-wide border border-transparent hover:border-slate-200"
                            >
                                Cancelar
                            </button>
                            {requestData.userId && (
                                <button
                                    onClick={onSubmitRequest}
                                    disabled={amountN <= 0 || !validTerm || amountN > liquidity.availableLiquidity}
                                    className="flex-1 justify-center whitespace-nowrap px-3 py-3 bg-[#19472D] hover:bg-[#10301B] text-white text-sm font-bold rounded-xl shadow-lg shadow-slate-900/20 hover:shadow-xl hover:shadow-slate-900/30 transition-all flex items-center gap-2.5 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed"
                                >
                                    Crear préstamo
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <ConfirmationModal
                isOpen={showLiquidityConfirm}
                onClose={() => setShowLiquidityConfirm(false)}
                onConfirm={confirmLiquidityLoan}
                title="Supera Liquidez Disponible"
                message={`El monto solicitado ($${pendingLoanData?.amount.toFixed(2)}) supera la liquidez actualmente disponible ($${liquidity.availableLiquidity.toFixed(2)}). ¿Deseas continuar con la generación de este préstamo?`}
                type="info"
                confirmText="Sí, Continuar"
            />
        </>
    );
}
