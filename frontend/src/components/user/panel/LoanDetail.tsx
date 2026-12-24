"use client";

import { Check, Minus } from 'lucide-react';
import { fmtMoney2, type LoanView } from '@/lib/memberFinance';
import { daysUntil, longDay, ecuadorDay, summarizeLoan } from '@/lib/memberPanel';
import { BigMoney, Card } from './ui';
import { ProgressRing } from './HomeCards';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthOf = (period: string) => MONTHS[Number(period.split('-')[1]) - 1] ?? period;
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const short = (period: string) => cap(monthOf(period).slice(0, 3));

type Installment = LoanView['installments'][number];

const STATUS: Record<string, { color: string; icon: React.ReactNode }> = {
    paid: { color: '#2E7D4F', icon: <Check className="h-3.5 w-3.5" strokeWidth={3} /> },
    partial: { color: '#C9A24A', icon: <Minus className="h-3.5 w-3.5" strokeWidth={3} /> },
    overdue: { color: '#C2412D', icon: <span className="text-sm font-black leading-none">!</span> },
    pending: { color: '#CFC9B8', icon: <span className="h-2 w-2 rounded-full bg-white" /> },
};

/** Las cuotas como un camino vertical, como en la app: estado, capital, interés y lo que falta. */
function InstallmentPath({ installments, today }: { installments: Installment[]; today: string }) {
    return (
        <ol aria-label="Cuotas del préstamo">
            {installments.map((inst, index) => {
                const status = STATUS[inst.status] ?? STATUS.pending;
                const last = index === installments.length - 1;
                const fine = [inst.capital, inst.interest, inst.combined].reduce((sum, c) => sum + (c?.fine || 0), 0);
                const dueDay = ecuadorDay(inst.due_date);
                const days = inst.status === 'overdue' ? Math.max(0, -daysUntil(dueDay, today)) : 0;
                const open = inst.status !== 'paid' && inst.totalPending > 0;
                return (
                    <li key={inst.period} className="flex gap-3">
                        <span className="flex w-[26px] shrink-0 flex-col items-center" aria-hidden="true">
                            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full text-white" style={{ background: status.color }}>{status.icon}</span>
                            {!last && <span className="my-0.5 w-[3px] flex-1 rounded-full bg-[#E4E1D6]" />}
                        </span>
                        <div className={`min-w-0 flex-1 ${last ? '' : 'pb-3.5'}`}>
                            <p className="flex items-baseline justify-between gap-2">
                                <span className="text-base font-semibold text-[#13251A]">{short(inst.period)} {inst.period.slice(0, 4)}</span>
                                <b className="font-display text-base font-extrabold text-[#13251A]">{fmtMoney2(inst.totalAmt)}</b>
                            </p>
                            <p className="text-[13px] leading-snug text-[#4B5A50]">
                                Capital {fmtMoney2(inst.capitalAmt)} · Interés {fmtMoney2(inst.interestAmt)}
                                {open ? ` · falta ${fmtMoney2(inst.totalPending)}` : ''}
                            </p>
                            {inst.status === 'overdue'
                                ? <p className="text-[13px] font-bold text-[#C2412D]">Atrasada {days} {days === 1 ? 'día' : 'días'}{fine > 0 ? ` · incluye ${fmtMoney2(fine)} de multa` : ''}</p>
                                : open && <p className="text-[13px] text-[#4B5A50]">Vence el {longDay(dueDay, today)}</p>}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

/** Préstamo, como en la app: anillo y monto pedido, lo que falta y el camino de cuotas. */
export default function LoanDetail({ loan, today, createdAt }: { loan: LoanView; today: string; createdAt?: string }) {
    const s = summarizeLoan(loan);
    const done = s.installmentsLeft === 0;
    const paidCount = loan.installments.filter((i) => i.status === 'paid').length;
    const progress = Math.max(0, Math.min(100, loan.progress));
    return (
        <div className="space-y-3.5">
            <section className="rounded-[26px] bg-[#1E4D2B] p-5 text-[#F6F5F0]">
                <div className="flex items-center gap-4">
                    <ProgressRing pct={loan.progress} size={104} stroke={10} track="rgba(246,245,240,0.14)" color="#C9A24A">
                        <span className="block font-display text-2xl font-extrabold leading-none text-white">{Math.round(loan.progress)}%</span>
                        <span className="mt-1 block text-xs text-white/80">devuelto</span>
                    </ProgressRing>
                    <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-[#C9A24A]">{createdAt ? `Préstamo de ${monthOf(ecuadorDay(createdAt).slice(0, 7))}` : 'Préstamo'}</p>
                        <p className="mt-1"><BigMoney value={loan.original} className="text-[36px]" /></p>
                        <p className="mt-1 text-[15px] text-white/85">{done ? 'Ya lo devolviste completo.' : 'Lo que pediste prestado.'}</p>
                    </div>
                </div>
                <span className="mt-3 block h-2 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
                    <span className="grow-in block h-full rounded-full bg-[#C9A24A]" style={{ width: `${progress}%` }} />
                </span>
                <p className="mt-2 text-[13px] text-white/85">
                    {String(loan.rate).replace('.', ',')} % de interés al mes · {loan.term} {loan.term === 1 ? 'cuota' : 'cuotas'}
                    {loan.notes ? ` · ${loan.notes}` : ''}
                </p>
            </section>

            {!done && (
                <Card className="space-y-2">
                    <p className="flex justify-between gap-2 text-[15px]"><span className="text-[#4B5A50]">Capital por devolver</span><b className="font-display font-extrabold text-[#13251A]">{fmtMoney2(s.capitalLeft)}</b></p>
                    <p className="flex justify-between gap-2 text-[15px]"><span className="text-[#4B5A50]">Interés por pagar</span><b className="font-display font-extrabold text-[#13251A]">{fmtMoney2(s.interestLeft)}</b></p>
                    {s.overdueInstallments > 0 && <p className="text-sm font-bold text-[#C2412D]">{s.overdueInstallments} {s.overdueInstallments === 1 ? 'cuota atrasada' : 'cuotas atrasadas'}</p>}
                </Card>
            )}

            <Card className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                    <p className="font-display text-[22px] font-extrabold text-[#13251A]">Tus {loan.installments.length} {loan.installments.length === 1 ? 'cuota' : 'cuotas'}</p>
                    <span className="text-[13px] text-[#4B5A50]">{paidCount} {paidCount === 1 ? 'pagada' : 'pagadas'}</span>
                </div>
                <InstallmentPath installments={loan.installments} today={today} />
            </Card>
        </div>
    );
}
