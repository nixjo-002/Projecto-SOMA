"use client";

import { ActionButton, InlineNotice, MoneyInput, textareaClass } from '@/components/ui/BrandForm';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, X, Send } from 'lucide-react';
import { fmtMoney2 } from '@/lib/memberFinance';
import { buildLoanSchedule, periodShortLabel } from '@/lib/loanSchedule';
import type { LoanRequestEligibility } from '@/lib/loanRequests';
import { monthsLabel } from '@/lib/loanRequests';
import { impactText, loanImpact, type ClosingImpact } from '@/lib/memberClosing';

interface Props {
    onClose: () => void;
    eligibility: LoanRequestEligibility;
    currentTime: Date;
    onSubmit: (form: { amount: number; termMonths: number; reason: string }) => Promise<void>;
    /** Monto y plazo ya llenos (la sugerencia de «Tu interés en diciembre»). */
    initial?: { amount: number; termMonths: number };
    /** Grupo con bolsas de capital: estima cómo cambia el cierre del socio con este préstamo. */
    closingGroupId?: string;
}

// Formulario del socio: monto, plazo y motivo, con la vista previa del plan de pago que
// generaría el préstamo si se aprueba hoy tal cual (misma lógica que el backend). Se monta
// solo mientras está abierto, así cada apertura empieza en blanco.
export default function LoanRequestForm({ onClose, eligibility, currentTime, onSubmit, initial, closingGroupId }: Props) {
    const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
    const [term, setTerm] = useState(initial ? Math.max(1, Math.min(initial.termMonths, eligibility.maxTerm)) : 1);
    const [reason, setReason] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');

    const amountN = Number(amount);
    const schedule = useMemo(
        () => buildLoanSchedule({ amount: amountN, ratePercent: eligibility.interestRate, termMonths: term, from: currentTime }),
        [amountN, eligibility.interestRate, term, currentTime],
    );

    const { minAmount, maxAmount, maxTerm } = eligibility;
    const amountError = amount === '' ? ''
        : !(amountN >= minAmount) ? `El monto mínimo es ${fmtMoney2(minAmount)}.`
            : maxAmount > 0 && amountN > maxAmount ? `El máximo en este grupo es ${fmtMoney2(maxAmount)}.`
                : !/^\d+(\.\d{1,2})?$/.test(amount.trim()) ? 'Usa como máximo dos decimales.'
                    : '';
    const canSend = amount !== '' && !amountError && term >= 1 && term <= maxTerm && !sending;

    // Efecto en el cierre (como en la app): el backend recalcula el reparto con este préstamo.
    // Se pide medio segundo después del último cambio y solo se muestra si costeó el mismo plan.
    const valid = closingGroupId && amount !== '' && !amountError && term >= 1 && term <= maxTerm;
    const impactKey = valid ? `${amountN}|${term}` : '';
    const [impact, setImpact] = useState<{ key: string; value: number | null } | null>(null);
    useEffect(() => {
        if (!impactKey || !closingGroupId) return;
        let active = true;
        const timer = window.setTimeout(() => {
            fetch(`/api/user/groups/${closingGroupId}/closing`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount: amountN, termMonths: term }),
            })
                .then(async (res) => (res.ok ? ((await res.json()) as { impact?: ClosingImpact }).impact ?? null : null))
                .catch(() => null)
                .then((value) => { if (active) setImpact({ key: impactKey, value: loanImpact(value, schedule.totalInterest) }); });
        }, 500);
        return () => { active = false; window.clearTimeout(timer); };
    }, [impactKey, closingGroupId, amountN, term, schedule.totalInterest]);
    const shownImpact = impact && impact.key === impactKey ? impact : null;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSend) return;
        setSending(true);
        setError('');
        try {
            await onSubmit({ amount: amountN, termMonths: term, reason });
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
        } finally {
            setSending(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#10301B]/40 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
            <form
                onSubmit={submit}
                onClick={(e) => e.stopPropagation()}
                className="animate-in fade-in slide-in-from-bottom-4 duration-300 flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-[26px]"
                aria-labelledby="loan-request-title"
            >
                <div className="flex items-center justify-between border-b border-[#EFEDE6] px-5 py-4 sm:px-6">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E7EFE6] text-[#1E4D2B]"><Banknote className="h-5 w-5" /></div>
                        <div>
                            <h2 id="loan-request-title" className="text-lg font-extrabold tracking-tight text-[#13251A]">Solicitar un préstamo</h2>
                            <p className="text-xs font-bold text-[#6B776F]">La administración la revisa y te responde por WhatsApp.</p>
                        </div>
                    </div>
                    <button type="button" onClick={onClose} className="rounded-full p-2 text-[#6B776F] hover:bg-[#F6F5F0] hover:text-[#4B5A50]" aria-label="Cerrar">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                    <div>
                        <label htmlFor="loan-amount" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">¿Cuánto necesitas?</label>
                        <MoneyInput
                            id="loan-amount"
                            large
                            value={amount}
                            onChange={(e) => setAmount(e.target.value.replace(',', '.'))}
                            placeholder="0.00"
                            autoFocus
                            invalid={!!amountError}
                        />
                        <InlineNotice error={!!amountError}>
                            {amountError || (maxAmount > 0 ? `Entre ${fmtMoney2(minAmount)} y ${fmtMoney2(maxAmount)}.` : `Desde ${fmtMoney2(minAmount)}.`)}
                        </InlineNotice>
                    </div>

                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[15px] font-bold text-[#13251A]">¿En cuántos meses lo pagas?</span>
                            <span className="rounded-full bg-[#F5ECD3] px-2.5 py-0.5 text-[13px] font-bold text-[#7A5B14]">{eligibility.interestRate}% mensual</span>
                        </div>
                        <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Plazo en meses">
                            {Array.from({ length: maxTerm }, (_, i) => i + 1).map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    role="radio"
                                    aria-checked={term === m}
                                    onClick={() => setTerm(m)}
                                    className={`press min-h-12 rounded-[14px] border font-display text-base font-extrabold transition ${term === m ? 'border-[#1E4D2B] bg-[#1E4D2B] text-[#E9D9AE]' : 'border-[#7B887D] bg-white text-[#13251A] hover:border-[#1E4D2B]'}`}
                                >
                                    {m}
                                </button>
                            ))}
                        </div>
                        <p className="mt-1.5 text-sm leading-snug text-[#4B5A50]">
                            Las cuotas empiezan en {periodShortLabel(eligibility.firstPeriod)} y vencen el día {eligibility.paymentDay} de cada mes. El grupo cierra en diciembre de {eligibility.cycleYear}, así que el plazo máximo hoy es {monthsLabel(maxTerm)}.
                        </p>
                    </div>

                    <div>
                        <label htmlFor="loan-reason" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">¿Para qué es? (opcional)</label>
                        <textarea
                            id="loan-reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value.slice(0, 500))}
                            rows={2}
                            placeholder="Ej.: arreglo de la casa, útiles escolares…"
                            className={textareaClass}
                        />
                    </div>

                    {schedule.rows.length > 0 && !amountError && (
                        <div className="overflow-hidden rounded-2xl border border-[#E4E1D6]">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEDE6] bg-[#F6F5F0] px-4 py-3">
                                <p className="text-xs font-extrabold uppercase tracking-widest text-[#4B5A50]">Así pagarías si se aprueba</p>
                                <p className="text-sm font-extrabold text-[#13251A]">Total {fmtMoney2(schedule.total)} <span className="font-bold text-[#6B776F]">({fmtMoney2(schedule.totalInterest)} de interés)</span></p>
                            </div>
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-[10px] font-extrabold uppercase tracking-widest text-[#6B776F]">
                                        <th className="px-4 py-2 text-left">Mes</th>
                                        <th className="px-4 py-2 text-right">Lo prestado</th>
                                        <th className="px-4 py-2 text-right">Interés</th>
                                        <th className="px-4 py-2 text-right">Cuota</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#EFEDE6] tabular-nums">
                                    {schedule.rows.map((row) => (
                                        <tr key={row.n}>
                                            <td className="px-4 py-2 font-bold text-[#4B5A50]">{periodShortLabel(row.period)}</td>
                                            <td className="px-4 py-2 text-right text-[#4B5A50]">{fmtMoney2(row.capital)}</td>
                                            <td className="px-4 py-2 text-right text-[#4B5A50]">{fmtMoney2(row.interest)}</td>
                                            <td className="px-4 py-2 text-right font-extrabold text-[#13251A]">{fmtMoney2(row.total)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {valid && (
                        <div className="rounded-2xl bg-[#F5ECD3] px-4 py-3 text-sm leading-relaxed text-[#5B4410]" aria-live="polite">
                            <p className="font-extrabold text-[#13251A]">Efecto estimado en tu cierre</p>
                            <p className="mt-0.5">{!shownImpact ? 'Estimando el efecto en tu cierre…'
                                : shownImpact.value === null ? 'No hay una estimación del reparto para este préstamo.'
                                    : `${impactText(shownImpact.value, fmtMoney2)} La estimación puede cambiar.`}</p>
                        </div>
                    )}

                    {error && <InlineNotice error>{error}</InlineNotice>}
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-[#EFEDE6] px-5 py-4 sm:px-6">
                    <ActionButton variant="text" tone="muted" label="Cancelar" onClick={onClose} />
                    <ActionButton type="submit" label="Enviar solicitud" busy={sending} disabled={!canSend && !sending} icon={<Send className="h-5 w-5 text-[#E9D9AE]" aria-hidden="true" />} className="flex-1 sm:flex-none" />
                </div>
            </form>
        </div>,
        document.body,
    );
}
