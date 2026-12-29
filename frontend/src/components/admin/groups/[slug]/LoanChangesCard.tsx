"use client";

import { CashStep } from '@/components/ui/CashStep';
import { InlineNotice, MoneyInput } from '@/components/ui/BrandForm';
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Landmark, X } from 'lucide-react';
import { fmtMoney2 } from '@/lib/memberFinance';
import { toCents } from '@/utils/money';
import { loanChangeTitle, loanPeriodName, type LoanChange } from '@/lib/loanChanges';

// El servidor verifica los saldos antes de aceptar cambios de plazo o liquidaciones.
export default function LoanChangesCard({ groupId, onChanged, onCount }: {
    groupId?: string; onChanged?: () => void; onCount?: (count: number) => void;
}) {
    const [failed, setFailed] = useState(false);
    const [items, setItems] = useState<LoanChange[]>([]);
    const [open, setOpen] = useState<LoanChange | null>(null);
    const [received, setReceived] = useState('');
    const [rejecting, setRejecting] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        if (!groupId) return;
        try {
            const res = await fetch(`/api/admin/loans/changes/${encodeURIComponent(groupId)}`, { cache: 'no-store' });
            if (!res.ok) throw new Error();
            const next = await res.json();
            if (!Array.isArray(next)) throw new Error();
            setItems(next);
            onCount?.(next.length);
            setFailed(false);
        } catch { setFailed(true); }
    }, [groupId, onCount]);

    useEffect(() => {
        void load();
        const tick = () => { if (document.visibilityState === 'visible') void load(); };
        const timer = window.setInterval(tick, 60_000);
        document.addEventListener('visibilitychange', tick);
        return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
    }, [load]);

    if (failed && !items.length) return <button className="min-h-11 px-3 text-sm font-bold" onClick={load}>No se pudieron consultar los cambios · Reintentar</button>;
    if (!items.length) return null;
    const collecting = open?.status === 'approved';
    const amount = Number(received.replace(',', '.'));
    const cents = Number.isFinite(amount) && received.trim() ? toCents(amount) : 0;

    const close = () => { if (!busy) { setOpen(null); setError(''); } };
    const submit = async () => {
        if (!open || !groupId || busy) return;
        setBusy(true);
        setError('');
        try {
            const action = rejecting ? 'reject' : collecting ? 'collect' : 'approve';
            const res = await fetch(`/api/admin/loans/changes/${encodeURIComponent(groupId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: open.id, action, ...(action === 'collect' ? { received: cents } : {}) }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(typeof data.message === 'string' ? data.message : 'Actualiza y revisa el saldo.');
            setOpen(null);
            await load();
            onChanged?.();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Actualiza y revisa el saldo.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <section aria-labelledby="loan-changes" className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3 sm:p-4">
            <div className="mb-1 flex items-center justify-between gap-3 px-1">
                <h2 id="loan-changes" className="text-sm font-black text-sky-900">Préstamos · {items.length} por atender</h2>
                <span className="text-xs font-bold text-sky-700">Plazos y liquidaciones</span>
            </div>
            <ul className="divide-y divide-sky-200/70">
                {items.map((item) => (
                    <li key={item.id}>
                        <button
                            type="button"
                            onClick={() => { setOpen(item); setReceived(''); setRejecting(false); setError(''); }}
                            className="press flex min-h-14 w-full items-center gap-3 px-1 py-2.5 text-left"
                        >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-sky-700 shadow-sm"><Landmark className="h-4 w-4" aria-hidden="true" /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold text-slate-900">{item.name}</span>
                                <span className="block text-xs text-slate-600">{loanChangeTitle(item)}</span>
                            </span>
                            <span className="shrink-0 text-sm font-black text-slate-900">{fmtMoney2(item.total / 100)}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>

            {open && (
                <div data-cash-screen className="soma-sheet fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-md" onClick={close}>
                    <CashStep onBack={close} />
                    <div role="dialog" aria-modal="true" aria-labelledby="loan-change-title" className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="mb-4 flex items-start justify-between gap-3">
                            <div>
                                <h3 id="loan-change-title" className="text-xl font-black text-slate-900">{rejecting ? '¿Rechazar solicitud?' : loanChangeTitle(open)}</h3>
                                <p className="text-sm text-slate-600">{open.name}</p>
                            </div>
                            <button data-cash-exit type="button" aria-label="Cerrar" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X className="h-5 w-5" /></button>
                        </div>
                        <p className="text-xs text-slate-500">Solicitó {open.requester}</p>
                        <p className="mt-1 font-display text-4xl font-extrabold text-slate-900">{fmtMoney2(open.total / 100)}</p>
                        <p className="mt-1 text-sm text-slate-600">Capital {fmtMoney2(open.capital / 100)} · Interés {fmtMoney2(open.interest / 100)}</p>
                        <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
                            {open.months ? 'Interés adicional' : 'Interés futuro a descontar'} · {fmtMoney2(Math.abs(open.extra) / 100)}
                        </p>
                        {open.schedule.length > 0 && (
                            <ul className="mt-3 divide-y divide-slate-100 text-sm">
                                {open.schedule.map((r) => (
                                    <li key={r.period} className="flex justify-between py-2">
                                        <span className="capitalize text-slate-600">{loanPeriodName(r.period)}</span>
                                        <span className="font-bold text-slate-900">{fmtMoney2((r.capital + r.interest) / 100)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <p className="mt-4 text-sm text-slate-600">
                            {rejecting
                                ? 'Se cerrará la solicitud sin modificar la deuda.'
                                : collecting
                                    ? 'Confirma solo si ya recibiste el dinero. Se registrará el pago en caja y se descontará el interés futuro.'
                                    : open.months
                                        ? 'Al aprobar se reemplazarán las cuotas pendientes por este calendario.'
                                        : 'Al aprobar se autoriza la liquidación. El descuento se aplica al registrar el cobro.'}
                        </p>
                        {collecting && !rejecting && (
                            <label className="mt-3 block">
                                <span className="mb-1.5 block text-[15px] font-bold text-slate-800">Monto recibido</span>
                                <MoneyInput
                                    value={received}
                                    onChange={(e) => setReceived(e.target.value.replace(',', '.'))}
                                    placeholder={(open.total / 100).toFixed(2)}
                                />
                            </label>
                        )}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <div className="mt-5 flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={submit}
                                disabled={busy || (!rejecting && collecting && cents !== open.total)}
                                className={`min-h-12 rounded-2xl px-4 font-black text-white transition disabled:opacity-50 ${rejecting ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#1E4D2B] hover:bg-[#173d22]'}`}
                            >
                                {busy ? 'Guardando…' : rejecting ? 'Confirmar rechazo' : collecting ? 'Registrar cobro y liquidar' : open.months ? 'Aprobar y actualizar cuotas' : 'Autorizar liquidación'}
                            </button>
                            <button type="button" disabled={busy} onClick={() => setRejecting(!rejecting)} className="min-h-12 rounded-2xl bg-slate-100 px-4 font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50">
                                {rejecting ? 'Volver' : 'Rechazar solicitud'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
