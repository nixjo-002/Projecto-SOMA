import { CashStep } from '@/components/ui/CashStep';
import { cashField, cashNumber } from './cashFields';
import type { Member } from '@/app/admin/groups/[slug]/types';
import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import React, { useState, useMemo } from 'react';
import FundingPreview from '@/components/capital/FundingPreview';
import { PartyPopper, Search, Wallet, Calendar, Package, DollarSign, CheckCircle2, Ticket, ShoppingBag, XCircle, AlertTriangle } from 'lucide-react';
import { ActivityAssignment, ExtraActivity } from './annual/activityTypes';
import { formatMemberName } from '@/lib/memberName';

// Extraído de ExtraActivityTab. Formulario de crear/editar una actividad extra:
// configuración (nombre, unidad, plazo, día límite, inversión) + asignación masiva de
// miembros con cantidad/precio. onCreate === handleCreateActivity/handleUpdateActivity.
export default function CreateActivityModal({
    members,
    currentTime,
    cycleYear,
    capitalDisponible,
    onClose,
    onCreate,
    saving,
    editingActivity,
    groupId,
}: {
    members: Member[];
    currentTime: Date;
    cycleYear?: number;
    capitalDisponible: number;
    getAvatarColor: (first: string, last: string) => string;
    onClose: () => void;
    onCreate: (data: { name: string; unitLabel: string; termMonths: number; paymentDeadlineDay: number; investmentCost: number; assignments: ActivityAssignment[] }) => void;
    saving: boolean;
    editingActivity?: ExtraActivity | null;
    /** Muestra de qué bolsas sale la inversión (FundingPreview; se oculta si el grupo no usa bolsas). */
    groupId?: string;
}) {
    const isEditing = !!editingActivity;
    const [name, setName] = useState(editingActivity?.name || '');
    const [unitLabel, setUnitLabel] = useState(editingActivity?.unitLabel || 'Unidades');
    const [termMonths, setTermMonths] = useState(String(editingActivity?.termMonths || '1'));
    const [paymentDeadlineDay, setPaymentDeadlineDay] = useState(String(editingActivity?.paymentDeadlineDay || '15'));
    const [investmentCost, setInvestmentCost] = useState(editingActivity ? String(editingActivity.investmentCost) : '');
    const [memberSearch, setMemberSearch] = useState('');
    const [assignments, setAssignments] = useState<ActivityAssignment[]>(editingActivity?.assignments || []);
    const [bulkQuantity, setBulkQuantity] = useState('');
    const [bulkPrice, setBulkPrice] = useState('');


    const normalize = (str: string) => str.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    const sortedMembers = useMemo(() =>
        members.filter(m => isEditing || !['suspended', 'settled'].includes(m.status)).sort((a, b) => `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`)),
        [members, isEditing]
    );

    const filteredMembers = useMemo(() => {
        const s = normalize(memberSearch);
        if (!s) return sortedMembers;
        return sortedMembers.filter(m =>
            normalize(`${m.first_name || ''} ${m.last_name || ''} ${m.middle_name || ''} ${m.second_last_name || ''}`).includes(s)
        );
    }, [sortedMembers, memberSearch]);

    const selectedIds = new Set(assignments.map(a => a.memberId));
    const visibleIds = new Set(filteredMembers.map(m => m.id));
    const visibleSelected = assignments.filter(a => visibleIds.has(a.memberId)).length;
    const allSelected = visibleSelected === visibleIds.size && visibleIds.size > 0;

    const toggleMember = (id: string) => {
        if (selectedIds.has(id)) {
            setAssignments(prev => prev.filter(a => a.memberId !== id));
        } else {
            setAssignments(prev => [...prev, { memberId: id, quantity: parseFloat(bulkQuantity) || 1, pricePerUnit: parseFloat(bulkPrice) || 0 }]);
        }
    };

    const toggleAll = () => {
        if (allSelected) {
            setAssignments(prev => prev.filter(a => !visibleIds.has(a.memberId)));
        } else {
            setAssignments(prev => [...prev, ...filteredMembers.filter(m => !selectedIds.has(m.id)).map(m => ({ memberId: m.id, quantity: parseFloat(bulkQuantity) || 1, pricePerUnit: parseFloat(bulkPrice) || 0 }))]);
        }
    };

    const updateAssignment = (id: string, field: 'quantity' | 'pricePerUnit', val: number) => {
        setAssignments(prev => prev.map(a => a.memberId === id ? { ...a, [field]: val } : a));
    };

    const applyBulkQuantity = () => {
        const q = parseFloat(bulkQuantity);
        if (q > 0) setAssignments(prev => prev.map(a => visibleIds.has(a.memberId) ? { ...a, quantity: q } : a));
    };

    const applyBulkPrice = () => {
        const p = parseFloat(bulkPrice);
        if (p > 0) setAssignments(prev => prev.map(a => visibleIds.has(a.memberId) ? { ...a, pricePerUnit: p } : a));
    };

    const totalRevenue = assignments.reduce((s, a) => s + a.quantity * a.pricePerUnit, 0);
    const investmentVal = parseFloat(investmentCost) || 0;
    const profit = totalRevenue - investmentVal;
    const maxCapital = isEditing ? capitalDisponible + (editingActivity?.investmentCost || 0) : capitalDisponible;
    const exceedsCapital = investmentVal > maxCapital;
    const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit' }).formatToParts(currentTime);
    const year = Number(localDate.find(part => part.type === 'year')?.value);
    const month = Number(localDate.find(part => part.type === 'month')?.value);
    const maxMonths = cycleYear && cycleYear !== year ? 0 : 12 - month;
    const termValid = Number.isInteger(Number(termMonths)) && Number(termMonths) > 0 && Number(termMonths) <= maxMonths;
    const canProceed = !!name.trim() && (isEditing || (termValid && investmentVal >= 0)) && Number.isInteger(Number(paymentDeadlineDay)) && Number(paymentDeadlineDay) > 0 && Number(paymentDeadlineDay) <= 31 && assignments.length > 0 && assignments.every(a => a.quantity > 0 && a.pricePerUnit > 0) && !exceedsCapital;

    const handleCreate = () => {
        onCreate({ name: name.trim(), unitLabel, termMonths: parseInt(termMonths) || 1, paymentDeadlineDay: parseInt(paymentDeadlineDay), investmentCost: parseFloat(investmentCost) || 0, assignments });
    };

    const unitPresets = [
        { label: 'Libras', icon: <Package className="w-3.5 h-3.5" /> },
        { label: 'Boletos', icon: <Ticket className="w-3.5 h-3.5" /> },
        { label: 'Unidades', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
    ];

    const nextMonth = new Date(year, month, 1);
    const nextMonthLabel = nextMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

    return (
        <div data-cash-screen className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:p-4" onClick={onClose}>
            <CashStep onBack={onClose} busy={saving} />
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 flex h-dvh w-full max-w-5xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-3xl" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-4 py-4 sm:px-8 sm:py-5">
                    <div className="flex items-center gap-4">
                        <div>
                            <h3 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-3">
                                <div className="p-2 bg-emerald-50 rounded-lg"><PartyPopper className="w-6 h-6 text-emerald-600" /></div>
                                {isEditing ? 'Editar Actividad' : 'Nueva actividad'}
                            </h3>
                            <p className="text-sm text-slate-500 font-medium mt-1 ml-1">{isEditing ? 'Editar nombre y etiqueta' : 'Configura la actividad y asigna miembros'}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button data-cash-exit onClick={onClose} className="p-2 hover:bg-slate-50 rounded-full transition-all text-slate-400 hover:text-slate-600"><XCircle className="w-6 h-6" /></button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto bg-slate-50/50">
                    <div className="p-3 sm:p-6 space-y-4">
                        {/* Capital Card */}
                        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl p-4 border border-emerald-200/60 shadow-sm">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-[10px] font-black text-emerald-600/70 uppercase tracking-widest mb-0.5">Disponible para invertir</p>
                                    <p className="text-2xl font-black text-emerald-700 tracking-tighter">${capitalDisponible.toFixed(2)} <span className="text-xs font-bold text-emerald-500/60">USD</span></p>
                                </div>
                                <div className="p-2.5 bg-emerald-100/80 rounded-xl"><Wallet className="w-5 h-5 text-emerald-600" /></div>
                            </div>
                        </div>

                        {!isEditing && !termValid && (
                            <p role="status" className="rounded-xl bg-[#F5ECD3] p-3 text-sm text-[#67470E]">
                                {cycleYear && year < cycleYear ? `Podrás crear actividades desde enero de ${cycleYear}.`
                                    : !maxMonths ? 'Ya no quedan meses de cobro en este ciclo.'
                                    : `Elige un plazo de 1 a ${maxMonths} meses para terminar este año.`}
                            </p>
                        )}

                        {/* Config Fields */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-sm font-semibold text-[#344C3A] mb-1.5 block">Nombre de la actividad</label>
                                    <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Venta de boletos"
                                        aria-label="Nombre de la actividad"
                                        className={`${cashField} w-full px-4`} />
                                </div>
                                <div>
                                    <label className="text-sm font-semibold text-[#344C3A] mb-1.5 block">Unidad de venta</label>
                                    <div className="grid grid-cols-3 gap-1.5 mt-1">
                                        {unitPresets.map(p => (
                                            <button key={p.label} aria-pressed={unitLabel === p.label} onClick={() => setUnitLabel(p.label)}
                                                className={`flex min-w-0 flex-col items-center justify-center gap-1 px-1 py-2 rounded-xl font-semibold text-xs transition-colors border ${unitLabel === p.label ? 'bg-emerald-50 text-emerald-700 border-emerald-400 shadow-sm' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'}`}>
                                                {p.icon}{p.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div>
                                    <label className="text-sm font-semibold text-[#344C3A] mb-1.5 block">Plazo de pago</label>
                                    <div className="relative">
                                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                        <input disabled={isEditing || !maxMonths} type="number" value={termMonths} onChange={e => setTermMonths(e.target.value)} min="1" max={Math.max(1, maxMonths)}
                                            aria-label="Plazo en meses" aria-invalid={!isEditing && maxMonths > 0 && !termValid} inputMode="numeric"
                                            className={`${cashNumber} w-full pl-10 pr-16`} />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">meses</span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sm font-semibold text-[#344C3A] mb-1.5 block">Día límite</label>
                                    <div className="relative">
                                        <input disabled={isEditing} type="number" value={paymentDeadlineDay} onChange={e => setPaymentDeadlineDay(e.target.value)} min="1" max="31"
                                            aria-label="Día límite del mes" inputMode="numeric"
                                            className={`${cashNumber} w-full pl-4 pr-20`} />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">del mes</span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sm font-semibold text-[#344C3A] mb-1.5 block">Inversión ($)</label>
                                    <div className="relative">
                                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                        <input disabled={isEditing} type="number" value={investmentCost} onChange={e => setInvestmentCost(e.target.value)} placeholder="0.00" step="0.01"
                                            aria-label="Inversión en dólares" aria-invalid={exceedsCapital} inputMode="decimal"
                                            className={`${cashNumber} w-full pl-9 pr-4`} />
                                    </div>
                                    {exceedsCapital && (
                                        <p className="text-xs font-bold text-rose-500 mt-1 flex items-center gap-1">
                                            <AlertTriangle className="w-3 h-3" /> Excede el capital disponible (${maxCapital.toFixed(2)})
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Bulk Controls + Stats */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                <p className="text-sm font-bold text-[#13251A]">Aplicar a {visibleSelected} seleccionados visibles</p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="text-[10px] font-black text-slate-400 uppercase">{assignments.length} en total</span>
                                    <span className="text-sm font-black text-emerald-700">Total: ${totalRevenue.toFixed(2)}</span>
                                    <span className="text-[10px] font-bold text-slate-400 italic">{!isEditing && termValid ? 'Cobro en ' + nextMonthLabel : ''}</span>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <div className="flex gap-2 items-end">
                                    <div className="flex-1">
                                        <label className="text-sm font-semibold text-[#344C3A] mb-1 block">Cantidad ({unitLabel})</label>
                                        <input disabled={isEditing} type="number" value={bulkQuantity} onChange={e => setBulkQuantity(e.target.value)} placeholder="Ej: 2" min="0" step="0.5"
                                            aria-label="Cantidad para los socios seleccionados" inputMode="decimal"
                                            className={`${cashNumber} w-full px-3`} />
                                    </div>
                                    <button onClick={applyBulkQuantity} disabled={isEditing || !bulkQuantity || !visibleSelected}
                                        className="min-h-12 px-4 py-2.5 bg-[#1E4D2B] text-white rounded-xl text-xs font-black hover:bg-black transition-all disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap shadow-sm hover:shadow-md active:scale-95">Aplicar</button>
                                </div>
                                <div className="flex gap-2 items-end">
                                    <div className="flex-1">
                                        <label className="text-sm font-semibold text-[#344C3A] mb-1 block">Precio unitario ($)</label>
                                        <input disabled={isEditing} type="number" value={bulkPrice} onChange={e => setBulkPrice(e.target.value)} placeholder="Ej: 2.50" min="0" step="0.01"
                                            aria-label="Precio por unidad para los socios seleccionados" inputMode="decimal"
                                            className={`${cashNumber} w-full px-3`} />
                                    </div>
                                    <button onClick={applyBulkPrice} disabled={isEditing || !bulkPrice || !visibleSelected}
                                        className="min-h-12 px-4 py-2.5 bg-[#1E4D2B] text-white rounded-xl text-xs font-black hover:bg-black transition-all disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap shadow-sm hover:shadow-md active:scale-95">Aplicar</button>
                                </div>
                            </div>
                        </div>

                        {/* Member Table */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                            <div className="p-4 border-b border-slate-100 flex items-center gap-3">
                                <div className="relative flex-1">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                    <input type="text" placeholder="Buscar por nombre..." value={memberSearch} onChange={e => setMemberSearch(e.target.value)}
                                        aria-label="Buscar socio por nombre"
                                        className={`${cashField} w-full pl-12 pr-4`} />
                                </div>
                            </div>
                            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                                <table className="block w-full text-left md:table">
                                    <thead className="sticky top-0 z-10 block bg-white md:table-header-group">
                                        <tr className="flex items-center gap-2 border-y border-slate-100 bg-white px-3 md:table-row">
                                            <th className="md:w-14 md:py-4 md:px-6">
                                                <button type="button" aria-pressed={allSelected} aria-label="Seleccionar socios visibles" disabled={isEditing} onClick={toggleAll} className={`size-11 my-1 md:size-7 rounded-xl border-2 flex items-center justify-center transition-all ${allSelected ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300 hover:border-emerald-400'}`}>
                                                    {allSelected && <CheckCircle2 className="w-4 h-4 text-white" />}
                                                </button>
                                            </th>
                                            <th className="text-sm font-semibold text-[#4B5A50] md:py-4 md:px-6">Socios</th>
                                            <th className="hidden md:table-cell py-4 px-6 text-[11px] font-black text-slate-400 uppercase tracking-widest text-center w-28">{unitLabel}</th>
                                            <th className="hidden md:table-cell py-4 px-6 text-[11px] font-black text-slate-400 uppercase tracking-widest text-center w-32">Precio/Unid</th>
                                            <th className="hidden md:table-cell py-4 px-6 text-[11px] font-black text-slate-400 uppercase tracking-widest text-right w-28">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="block divide-y divide-slate-200 md:table-row-group">
                                        {filteredMembers.map(member => {
                                            const sel = selectedIds.has(member.id);
                                            const a = assignments.find(x => x.memberId === member.id);
                                            const tot = a ? a.quantity * a.pricePerUnit : 0;
                                            return (
                                                <tr key={member.id} className={`grid grid-cols-2 items-center gap-x-3 px-3 py-2 md:table-row hover:bg-slate-50/80 cursor-default group ${sel ? 'bg-emerald-50/30' : ''}`}>
                                                    <td className="col-start-1 row-start-1 md:py-4 md:px-6">
                                                        <button type="button" aria-pressed={sel} aria-label={formatMemberName(member)} disabled={isEditing} onClick={() => toggleMember(member.id)} className={`size-11 my-1 md:size-7 rounded-xl border-2 flex items-center justify-center transition-all ${sel ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300 hover:border-emerald-400'}`}>
                                                            {sel && <CheckCircle2 className="w-4 h-4 text-white" />}
                                                        </button>
                                                    </td>
                                                    <td className="col-span-2 col-start-1 row-start-1 ml-14 min-w-0 md:ml-0 md:py-4 md:px-6">
                                                        <div className="flex items-center gap-2 [overflow-wrap:anywhere]">
                                                            <GroupAvatar member={member} size={40} />
                                                            <div className="font-bold text-slate-900 group-hover:text-emerald-600 transition-colors">
                                                                {formatMemberName(member)}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className={`min-w-0 md:table-cell md:py-4 md:px-4 ${sel ? 'block' : 'hidden'}`}>
                                                        <span className="mb-1 block text-sm font-medium text-[#4B5A50] md:hidden">Cantidad</span>
                                                        {sel ? (
                                                            <input disabled={isEditing} type="number" value={a?.quantity || ''} onChange={e => updateAssignment(member.id, 'quantity', parseFloat(e.target.value) || 0)} min="0" step="0.5"
                                                                aria-label={'Cantidad de ' + formatMemberName(member)} inputMode="decimal"
                                                                className={`${cashNumber} w-full px-3 text-right sm:w-24`} />
                                                        ) : <span className="text-slate-200">—</span>}
                                                    </td>
                                                    <td className={`min-w-0 md:table-cell md:py-4 md:px-4 ${sel ? 'block' : 'hidden'}`}>
                                                        <span className="mb-1 block text-sm font-medium text-[#4B5A50] md:hidden">Precio unitario ($)</span>
                                                        {sel ? (
                                                            <input disabled={isEditing} type="number" value={a?.pricePerUnit || ''} onChange={e => updateAssignment(member.id, 'pricePerUnit', parseFloat(e.target.value) || 0)} min="0" step="0.01" placeholder="0.00"
                                                                aria-label={'Precio por unidad de ' + formatMemberName(member)} inputMode="decimal"
                                                                className={`${cashNumber} w-full px-3 text-right sm:w-28`} />
                                                        ) : <span className="text-slate-200">—</span>}
                                                    </td>
                                                    <td className={`col-span-2 text-right pt-2 md:table-cell md:py-4 md:px-6 ${sel ? 'block' : 'hidden'}`}>
                                                        <span className="text-sm text-[#4B5A50] md:hidden">Total </span>
                                                        {sel ? <span className={`text-sm font-black ${tot > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>${tot.toFixed(2)}</span> : <span className="text-slate-200">—</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Financial Summary */}
                        {assignments.length > 0 && (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 text-center">
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Inversión</p>
                                    <p className="text-xl font-black text-slate-800">${(parseFloat(investmentCost) || 0).toFixed(2)}</p>
                                </div>
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 text-center">
                                    <p className="text-[9px] font-black text-indigo-500 uppercase tracking-widest mb-1">Ingresos</p>
                                    <p className="text-xl font-black text-indigo-600">${totalRevenue.toFixed(2)}</p>
                                </div>
                                <div className={`rounded-2xl border shadow-sm p-4 text-center ${profit >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Ganancia</p>
                                    <p className={`text-xl font-black ${profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>${profit.toFixed(2)}</p>
                                </div>
                            </div>
                        )}
                        {!isEditing && groupId && investmentVal > 0 && (
                            <FundingPreview groupId={groupId} amount={investmentVal} interestTotal={profit > 0 ? profit : undefined} label="costo de la actividad" />
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-3 py-3 sm:px-8 sm:py-4 border-t border-slate-100 bg-white flex items-center justify-end shrink-0">
                    <div className="flex items-center gap-3">
                        <button data-cash-exit onClick={onClose} className="px-2 sm:px-5 py-2.5 text-slate-600 hover:text-slate-700 font-bold rounded-xl hover:bg-slate-100 transition-all">Cancelar</button>
                        <button onClick={handleCreate} disabled={saving || !canProceed}
                            className="flex items-center gap-2 bg-[#1E4D2B] hover:bg-emerald-900 text-white px-3 sm:px-6 min-h-12 py-2.5 rounded-2xl font-black shadow-lg transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100">
                            <CheckCircle2 className="w-5 h-5" />{saving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Crear actividad'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
