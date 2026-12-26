"use client";

// «Multa incluida · Ver cálculo» de un cargo atrasado (como FineLinks de la app,
// mobile/src/member/LoanFine.tsx): abre la fórmula paso a paso, la misma que el servidor
// manda a la app (lib/fineSteps).

import { useState } from 'react';
import { Calculator, ChevronRight } from 'lucide-react';
import { fmtMoney2 } from '@/lib/memberFinance';
import { fineSteps } from '@/lib/fineSteps';
import { longDay, monthName, type DueLine } from '@/lib/memberPanel';
import { Sheet } from './ui';

const RUST = '#B42318';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function FineLink({ line, config, today, titled = false }: { line: DueLine; config: unknown; today: string; titled?: boolean }) {
    const [open, setOpen] = useState(false);
    const { charge, label } = line;
    if (charge.fine <= 0) return null;
    const steps = open ? fineSteps([charge], config) : [];
    const base = line.pendingBase;
    const percent = steps.some((s) => s.formula.includes('%'));
    const loan = charge.type === 'loan_interest' || charge.type === 'loan_payment';
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="press mt-1 flex min-h-11 w-full items-center gap-2.5 rounded-2xl bg-[#FBE9E5] px-3 py-2 text-left"
                style={{ color: RUST }}
            >
                <Calculator className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-tight"><b className="block text-sm">{titled ? label : 'Multa incluida'}</b><span className="text-xs">{titled ? `${monthName(Number(charge.period.slice(5, 7)) - 1)} ${charge.period.slice(0, 4)}` : plural(charge.daysOverdue, 'día', 'días')} · Ver cálculo</span></span>
                <b className="font-display">{fmtMoney2(charge.fine)}</b>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            {open && (
                <Sheet title="Cálculo de la multa" onClose={() => setOpen(false)}>
                    <p className="-mt-2 mb-3 text-[13px] text-[#4B5A50]">{label} · {monthName(Number(charge.period.slice(5, 7)) - 1)} {charge.period.slice(0, 4)} · Al {longDay(today)}</p>
                    <section className="space-y-3 rounded-2xl border border-[#E4E1D6] p-4">
                        <p className="flex items-center justify-between gap-2">
                            <b className="font-display text-lg">Venció el {longDay(line.dueDay)}</b>
                            <span className="rounded-full bg-[#FBE9E5] px-3 py-1 text-[13px] font-bold" style={{ color: RUST }}>{plural(charge.daysOverdue, 'día', 'días')}</span>
                        </p>
                        {steps.length ? (
                            <>
                                <p className="text-sm text-[#4B5A50]">{percent ? (loan ? 'El porcentaje se aplica al interés pendiente de la cuota.' : 'El porcentaje se aplica a lo que falta pagar de este valor.') : 'El grupo aplica un valor fijo por atraso.'}</p>
                                <ol className="space-y-2.5">
                                    {steps.map((step, j) => (
                                        <li key={j} className="flex items-center gap-3">
                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FBE9E5] text-sm font-bold" style={{ color: RUST }}>{j + 1}</span>
                                            <span className="min-w-0 flex-1"><b className="block text-[15px]">{step.label}</b><span className="text-[13px] text-[#4B5A50]">{step.formula}</span></span>
                                            <b className="font-display">{fmtMoney2(step.amount)}</b>
                                        </li>
                                    ))}
                                </ol>
                            </>
                        ) : (
                            <p className="text-sm text-[#4B5A50]">La multa se calcula con las reglas del grupo para este valor.</p>
                        )}
                        <p className="flex justify-between gap-2 rounded-xl bg-[#FBE9E5] px-3 py-2" style={{ color: RUST }}><b>Multa acumulada</b><b className="font-display">{fmtMoney2(charge.fine)}</b></p>
                        <p className="flex items-baseline justify-between gap-3 text-[15px]"><span className="text-[#4B5A50]">Saldo sin multa</span><b className="font-display">{fmtMoney2(base)}</b></p>
                        <p className="flex items-baseline justify-between gap-3 border-t border-[#E4E1D6] pt-2 text-[15px]"><span className="text-[#4B5A50]">Total vencido</span><b className="font-display text-lg">{fmtMoney2(line.amount)}</b></p>
                    </section>
                </Sheet>
            )}
        </>
    );
}
