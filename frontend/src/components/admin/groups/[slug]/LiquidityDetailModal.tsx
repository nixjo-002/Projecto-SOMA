import { CashStep } from '@/components/ui/CashStep';
import React, { useState, useEffect, useEffectEvent, useMemo } from 'react';
import { X, Trash2, ArrowUpCircle, ArrowDownCircle, Info, Calculator } from 'lucide-react';
import { motion, AnimatePresence } from '@/components/ui/motion';
import { toast } from 'sonner';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import { mobileDollars as fmt } from '@/lib/mobileDollars';
import { fromCents, toCents } from '@/utils/money';
import PayPersonPanel from './liquidity/PayPersonPanel';

interface Movement {
    id: string;
    type: 'in' | 'out';
    recoverable?: boolean;
    amount: string;
    paid_amount: string;
    description: string;
    date: string;
    period: string;
    created_at?: string | null;
    /** Abonos hechos con el ahorro de cuota de un socio (docs/pago-de-egreso-con-ahorro.md). */
    savings_payments?: { id: string; amount: string | number; paid_at: string; user_id: string; full_name: string }[];
}

interface MovementGroup {
    key: string;           // normalized (uppercase) description for grouping
    label: string;         // original description from first item (for display)
    items: Movement[];     // all movements in this group, newest first
    totalAmount: number;
    totalPaid: number;
    totalPending: number;
    latestDate: string;    // used to sort groups
}

interface LiquidityDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    groupId: string;
    period: string; // YYYY-MM
    officialCapital: number | undefined;
    monthLabel: string;
    onRefresh?: () => void;
}

// ─── helpers ────────────────────────────────────────────────────────────────

function pending(m: Movement) {
    return m.type === 'out' && m.recoverable !== false
        ? Math.max(0, toCents(m.amount) - toCents(m.paid_amount)) : 0;
}

export function groupByDescription(movements: Movement[]): MovementGroup[] {
    const map = new Map<string, MovementGroup>();

    for (const m of movements) {
        const key = [m.type, m.recoverable === false ? 'final' : 'normal', m.description.trim().toUpperCase()].join(':');
        if (!map.has(key)) {
            map.set(key, {
                key,
                label: m.description.trim(),
                items: [],
                totalAmount: 0,
                totalPaid: 0,
                totalPending: 0,
                latestDate: m.date,
            });
        }
        const group = map.get(key)!;
        group.items.push(m);
        group.totalAmount += Number(m.amount);
        group.totalPaid += Number(m.paid_amount);
        group.totalPending = fromCents(toCents(group.totalPending) + pending(m));
        if (new Date(m.date) > new Date(group.latestDate)) {
            group.latestDate = m.date;
        }
    }

    // Sort items within each group newest first
    for (const group of map.values()) {
        group.items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    // Sort groups by most recent movement first
    return Array.from(map.values()).sort(
        (a, b) => new Date(b.latestDate).getTime() - new Date(a.latestDate).getTime()
    );
}

const fmtDate = (d: string) =>
    new Date(d).toLocaleDateString('es-EC', {
        timeZone: 'America/Guayaquil',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

// ─── component ──────────────────────────────────────────────────────────────

export default function LiquidityDetailModal({
    isOpen,
    onClose,
    groupId,
    officialCapital,
    monthLabel,
    onRefresh
}: LiquidityDetailModalProps) {
    const [failed, setFailed] = useState(false);
    const [movements, setMovements] = useState<Movement[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [payingId, setPayingId] = useState<string | null>(null);
    // Persona (grupo de egresos) que se está pagando sobre su total.
    const [payingGroupKey, setPayingGroupKey] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

    const loadMovements = useEffectEvent(() => { void fetchMovements(); });
    useEffect(() => {
        if (isOpen && groupId) {
            loadMovements();
        }
    }, [isOpen, groupId]);

    const fetchMovements = async () => {
        setIsLoading(true);
        setFailed(false);
        try {
            const res = await fetch(`/api/admin/groups/${groupId}/liquidity/movements`);
            if (!res.ok) throw new Error('Failed to fetch');
            const data = await res.json();
            setMovements(data);
        } catch (err) {
            setFailed(true);
            console.error(err);
            toast.error('No se pudieron cargar los movimientos');
        } finally {
            setIsLoading(false);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTargetId) return;
        try {
            const res = await fetch(`/api/admin/groups/liquidity/movements/${deleteTargetId}`, {
                method: 'DELETE'
            });
            if (!res.ok) throw new Error('Failed');
            toast.success('Movimiento eliminado');
            setDeleteTargetId(null);
            fetchMovements();
            onRefresh?.();
        } catch (err) {
            console.error(err);
            toast.error('Error al eliminar');
        }
    };

    const undoSavingsPayment = async (paymentId: string) => {
        setIsSaving(true);
        try {
            const res = await fetch(`/api/admin/groups/liquidity/savings-payments/${paymentId}`, { method: 'DELETE' });
            const body: unknown = await res.json().catch(() => null);
            if (!res.ok) {
                const message = body && typeof body === 'object' && 'message' in body ? String((body as { message: unknown }).message) : 'No se pudo deshacer';
                throw new Error(message);
            }
            toast.success('Abono con ahorro deshecho: el ahorro vuelve al socio');
            fetchMovements();
            onRefresh?.();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'No se pudo deshacer');
        } finally {
            setIsSaving(false);
        }
    };

    const totalPending = fromCents(movements.reduce((sum, m) => sum + pending(m), 0));
    const groups = useMemo(() => groupByDescription(movements), [movements]);

    if (!isOpen) return null;

    // ─── shared movement row renderer ───────────────────────────────────────
    const renderMovementRow = (m: Movement, compact = false) => {
        const amountVal = Number(m.amount);
        const paidVal = Number(m.paid_amount);
        const isCompleted = !pending(m);

        return (
            <div key={m.id} className="group flex flex-col gap-2 p-4 bg-white border border-slate-100 rounded-2xl hover:border-slate-200 hover:shadow-md transition-all">
                <div className="flex flex-wrap items-center gap-3">
                    {!compact && (
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.type === 'in' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                            {m.type === 'in' ? <ArrowUpCircle className="w-5 h-5" /> : <ArrowDownCircle className="w-5 h-5" />}
                        </div>
                    )}
                    <div className="flex-1 min-w-0">
                        {!compact && (
                            <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-800 truncate">{m.description}</p>
                                {m.type === 'out' && (
                                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                        {m.recoverable === false ? 'Gasto' : isCompleted ? 'Devuelto' : 'Por devolver'}
                                    </span>
                                )}
                            </div>
                        )}
                        {compact && m.type === 'out' && (
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full inline-block mb-1 ${isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                {m.recoverable === false ? 'Gasto' : isCompleted ? 'Devuelto' : 'Por devolver'}
                            </span>
                        )}
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            {fmtDate(m.date)}
                        </p>
                    </div>
                    <div className="text-right break-words flex flex-col items-end">
                        <span className={`text-lg font-black tracking-tight ${m.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {m.type === 'in' ? '+' : '-'}${amountVal.toFixed(2)}
                        </span>
                        {m.type === 'out' && paidVal > 0 && !isCompleted && (
                            <span className="text-[10px] font-bold text-slate-400">Pagado: ${paidVal.toFixed(2)}</span>
                        )}
                    </div>

                    <div className="flex items-center gap-1">
                        {!compact && m.type === 'out' && !isCompleted && (
                            <button
                                onClick={() => {
                                    if (payingId === m.id) setPayingId(null);
                                    else {
                                        setPayingId(m.id);
                                        setPayingGroupKey(null);
                                    }
                                }}
                                className={`p-2 rounded-xl transition-all font-black text-[10px] uppercase tracking-widest border-2 ${payingId === m.id ? 'bg-slate-800 border-slate-800 text-white' : 'border-slate-100 text-slate-400 hover:border-slate-300 hover:text-slate-600'}`}
                            >
                                Devolución
                            </button>
                        )}
                        <button
                            aria-label={"Eliminar " + m.description} onClick={() => setDeleteTargetId(m.id)}
                            className="p-2.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {(m.savings_payments ?? []).length > 0 && (
                    <ul className="space-y-1.5" aria-label="Pagado con ahorro">
                        {(m.savings_payments ?? []).map((p) => (
                            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                                <span>
                                    <b>${Number(p.amount).toFixed(2)}</b> pagados con el ahorro de <b className="capitalize">{p.full_name.toLocaleLowerCase('es')}</b>
                                    <span className="text-emerald-700"> · se descuenta de su cierre</span>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => undoSavingsPayment(p.id)}
                                    disabled={isSaving}
                                    className="min-h-11 rounded-lg px-3 font-bold text-emerald-800 hover:bg-white disabled:opacity-50 sm:min-h-0 sm:py-1"
                                >
                                    Deshacer
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                {!compact && !isCompleted && payingId === m.id && (
                    <PayPersonPanel groupId={groupId} label={m.description} items={[m]}
                        onCancel={() => setPayingId(null)}
                        onPaid={() => { setPayingId(null); void fetchMovements(); onRefresh?.(); }} />
                )}
            </div>
        );
    };

    // ─── grouped view renderer ───────────────────────────────────────────────
    const renderGroupedView = () => (
        <div className="space-y-4">
            {groups.map((group) => {
                const hasPending = group.totalPending > 0;
                const expense = group.items[0].recoverable === false;
                const hasIncome = group.items.some(i => i.type === 'in');

                return (
                    <div key={group.key} className="rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
                        {/* Group Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-3.5 bg-slate-50 border-b border-slate-100">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center">
                                    <span className="text-xs font-black text-slate-600">
                                        {group.label.charAt(0).toUpperCase()}
                                    </span>
                                </div>
                                <div>
                                    <p className="font-black text-slate-800 text-sm uppercase tracking-wide">
                                        {group.label}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-bold">
                                        {group.items.length} movimiento{group.items.length !== 1 ? 's' : ''}
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                            <div className="text-right break-words">
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{hasIncome ? 'Ingresos' : expense ? 'Gastos' : hasPending ? 'Por devolver' : 'Devuelto'}</p>
                                <p className={`text-lg font-black tracking-tight ${hasPending ? 'text-rose-600' : hasIncome ? 'text-emerald-600' : 'text-slate-400'}`}>
                                    {fmt(hasIncome || expense ? group.totalAmount : group.totalPending)}
                                </p>
                                {group.totalPaid > 0 && group.totalPending > 0 && (
                                    <p className="text-[10px] text-slate-400 font-bold">
                                        Pagado: {fmt(group.totalPaid)}
                                    </p>
                                )}
                            </div>
                            {hasPending && (
                                <button
                                    type="button"
                                    onClick={() => setPayingGroupKey(payingGroupKey === group.key ? null : group.key)}
                                    aria-expanded={payingGroupKey === group.key}
                                    className={`min-h-11 rounded-xl px-4 text-xs font-black uppercase tracking-widest transition-all ${payingGroupKey === group.key ? 'bg-slate-800 text-white' : 'bg-emerald-600 text-white shadow-md shadow-emerald-600/15 hover:bg-emerald-700'}`}
                                >
                                    Registrar devolución
                                </button>
                            )}
                            </div>
                        </div>

                        {hasPending && payingGroupKey === group.key && (
                            <PayPersonPanel
                                groupId={groupId}
                                label={group.label}
                                items={group.items}
                                onCancel={() => setPayingGroupKey(null)}
                                onPaid={() => {
                                    setPayingGroupKey(null);
                                    fetchMovements();
                                    onRefresh?.();
                                }}
                            />
                        )}

                        {/* Group Items */}
                        <div className="p-3 space-y-2 bg-white">
                            {group.items.map((m) => renderMovementRow(m, true))}
                        </div>
                    </div>
                );
            })}
        </div>
    );

    // ─── flat view renderer ──────────────────────────────────────────────────
    const renderFlatView = () => (
        <div className="space-y-2">
            {movements.map((m) => renderMovementRow(m, false))}
        </div>
    );

    return (
        <div data-cash-screen role="dialog" aria-modal="true" aria-label="Devoluciones y ajustes" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:p-4" onClick={onClose}>
          <CashStep onBack={() => {
            if (deleteTargetId) setDeleteTargetId(null);
            else if (payingGroupKey || payingId) { setPayingGroupKey(null); setPayingId(null); }
            else onClose();
          }} busy={isSaving} />
            <style jsx global>{`
                input[type='number']::-webkit-inner-spin-button,
                input[type='number']::-webkit-outer-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }
                input[type='number'] {
                    -moz-appearance: textfield;
                }
            `}</style>
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ duration: 0.2 }}
                className="flex h-dvh w-full max-w-4xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-[2.5rem]"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white p-4 sm:p-8">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                            <Calculator className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-[#19472D]">Devoluciones y ajustes</h3>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{monthLabel}</p>
                        </div>
                    </div>
                    <button data-cash-exit aria-label="Cerrar devoluciones" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-2.5 hover:bg-white rounded-full transition-all shadow-sm border border-transparent hover:border-slate-100">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-4 sm:space-y-8 sm:p-8">
                    <dl className="flex flex-wrap gap-4 rounded-2xl bg-[#EFF4EE] p-4 text-[#19472D]">
                        <div className="flex-1"><dt className="text-sm">Saldo al cierre</dt><dd className="text-xl font-bold tabular-nums">{officialCapital === undefined ? '—' : fmt(officialCapital)}</dd></div>
                        <div className="flex-1"><dt className="text-sm">Por devolver</dt><dd className="text-xl font-bold tabular-nums">{isLoading || failed ? '—' : fmt(totalPending)}</dd></div>
                    </dl>
                    {movements.length > 0 && <p className="text-sm text-[#536358]">El pendiente incluye las devoluciones de todos los meses.</p>}

                    {/* Movements List */}
                    <div className="space-y-4">
                        {movements.length > 0 && (
                            <div role="group" aria-label="Orden del historial" className="mb-3 flex rounded-2xl bg-[#E5EAE3] p-1">
                                <button aria-pressed={viewMode === 'grouped'} onClick={() => { setPayingId(null); setViewMode('grouped'); }}
                                    className="min-h-11 flex-1 rounded-xl text-sm font-bold aria-pressed:bg-white">Por concepto</button>
                                <button aria-pressed={viewMode === 'flat'} onClick={() => { setPayingGroupKey(null); setViewMode('flat'); }}
                                    className="min-h-11 flex-1 rounded-xl text-sm font-bold aria-pressed:bg-white">Por fecha</button>
                            </div>
                        )}
                        {isLoading ? (
                            <div className="py-12 flex flex-col items-center gap-3 opacity-30">
                                <div className="w-8 h-8 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                                <p className="text-sm font-bold">Cargando movimientos...</p>
                            </div>
                        ) : failed ? <button className="min-h-11 font-bold" onClick={fetchMovements}>Reintentar carga</button> : movements.length === 0 ? (
                            <div className="py-8 px-4 text-center flex flex-col items-center gap-3">
                                <Info className="w-8 h-8 text-slate-300" />
                                <p className="text-sm text-[#536358]">Aquí verás los ingresos y salidas manuales de todos los meses.</p>
                            </div>
                        ) : (
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={viewMode}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.18 }}
                                >
                                    {viewMode === 'grouped' ? renderGroupedView() : renderFlatView()}
                                </motion.div>
                            </AnimatePresence>
                        )}
                    </div>
                </div>

            </motion.div>
            <ConfirmationModal isOpen={Boolean(deleteTargetId)} onClose={() => setDeleteTargetId(null)} onConfirm={confirmDelete} type="danger" title="Eliminar movimiento" message="El movimiento se eliminará del cálculo de liquidez del grupo." confirmText="Eliminar movimiento" />
        </div>
    );
}
