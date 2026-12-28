"use client";

// Préstamo del socio, lo que la app sumó en 0.9 (mobile/src/member/LoanPanel.tsx y
// LoanFine.tsx): el saldo de todos sus préstamos con las multas, el cálculo de cada multa,
// los intereses del ciclo y la opción de liquidar hoy o ampliar el plazo. Los montos vienen
// de `memberLoans` (la misma vista que arma el servidor para la app) y las opciones de
// `lib/loanOptions` (copia de la app); el backend vuelve a calcular todo antes de aceptar.

import { useEffect, useState } from 'react';
import { Calculator, ChevronRight, Clock, TrendingUp } from 'lucide-react';
import { fmtMoney2 } from '@/lib/memberFinance';
import { longDay } from '@/lib/memberPanel';
import { loanArrears, loanTotals, repaymentOptions, type MemberLoan } from '@/lib/loanOptions';
import { toCents } from '@/utils/money';
import { loanPeriodName as periodName } from '@/lib/loanChanges';
import { BigMoney, Card, Eyebrow, Hero, Segmented, Sheet } from './ui';

const RUST = '#B42318';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Line({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
    return (
        <p className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="text-[#4B5A50]">{label}</span>
            <b className={`font-display font-extrabold text-[#13251A] ${strong ? 'text-lg' : ''}`}>{fmtMoney2(value)}</b>
        </p>
    );
}

type Installment = MemberLoan['installments'][number];

/** Saldo de todos los préstamos, multas vencidas y los intereses que aportan al grupo. */
export function LoanOverview({ loans, account, today, year, stale }: { loans: MemberLoan[]; account: string; today: string; year: number; stale?: boolean }) {
    if (!loans.length) return null;
    const totals = loanTotals(loans);
    const late = loanArrears(loans);
    const mixed = loans.some((l) => l.rate > 0 && !l.interestTotal && l.capitalTotal > l.original);
    const pct = totals.projected ? Math.min(100, (100 * totals.paid) / totals.projected) : 0;
    return (
        <>
            <Hero>
                <p className="text-[13px] font-extrabold uppercase tracking-[0.1em] text-[#C9A24A]">{account} · {year}</p>
                <p className="mt-2 text-[15px] text-white/85">{late.known ? 'Saldo total de préstamos' : 'Saldo de préstamos sin multas'}</p>
                <p className="mt-1 text-white"><BigMoney value={totals.balance + (late.known ? late.fine : 0)} className="text-[40px]" /></p>
                <div className="my-3 h-px bg-white/25" />
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <p className="text-[13px] text-white/80">{mixed ? 'Saldo combinado' : 'Capital'}</p>
                        <p className="font-display text-xl font-extrabold text-white">{fmtMoney2(mixed ? totals.balance : totals.capital)}</p>
                    </div>
                    <div>
                        <p className="text-[13px] text-white/80">{mixed ? 'Interés desglosado' : 'Interés pendiente'}</p>
                        <p className="font-display text-xl font-extrabold text-white">{fmtMoney2(totals.future)}</p>
                    </div>
                </div>
                {late.known && late.fine > 0 && <p className="mt-2 text-[13px] text-white/85">Incluye {fmtMoney2(late.fine)} de multas</p>}
            </Hero>

            <LoanFine rows={loans.flatMap((l) => l.installments)} today={today} account={account} stale={stale} />

            {mixed ? (
                <Card><p className="text-sm text-[#4B5A50]">Hay cuotas antiguas sin desglose. Consulta con administración para conocer el interés total.</p></Card>
            ) : (
                <Card className="space-y-3">
                    <p className="flex items-center gap-2 font-display text-lg font-extrabold"><TrendingUp className="h-5 w-5 text-[#1E4D2B]" aria-hidden="true" />Intereses del ciclo</p>
                    <p className="text-sm text-[#4B5A50]">{account === 'Mi cuenta' ? 'Tus préstamos aportarían al grupo' : 'Sus préstamos aportarían al grupo'}</p>
                    <p><BigMoney value={totals.projected} className="text-[32px]" /></p>
                    <span className="block h-2.5 overflow-hidden rounded-full bg-[#E9D9A8]" aria-hidden="true">
                        <span className="grow-in block h-full rounded-full bg-[#1E4D2B]" style={{ width: `${pct}%` }} />
                    </span>
                    <div className="grid grid-cols-2 gap-3">
                        {([['Pagados', totals.paid, '#1E4D2B'], ['Por pagar', totals.future, '#E9D9A8']] as const).map(([label, value, color]) => (
                            <div key={label}>
                                <p className="flex items-center gap-2 text-[13px] text-[#4B5A50]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />{label}</p>
                                <p className="font-display text-lg font-extrabold">{fmtMoney2(value)}</p>
                            </div>
                        ))}
                    </div>
                    <p className="text-[13px] text-[#4B5A50]">Proyección si se cumple el calendario actual. El reparto que recibe la cuenta se calcula por separado.</p>
                </Card>
            )}
        </>
    );
}

/** Cuotas vencidas de préstamo: total, multa incluida y su cálculo paso a paso. */
function LoanFine({ rows, today, account, stale }: { rows: Installment[]; today: string; account: string; stale?: boolean }) {
    const [open, setOpen] = useState(false);
    const overdue = rows.filter((r) => r.status === 'overdue');
    if (!overdue.length) return null;
    const { fine, due, base, growth, days, known } = loanArrears([{ installments: overdue }]);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className="press block w-full text-left">
                <Card className="space-y-3.5">
                    <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FBE9E5]"><Clock className="h-6 w-6" style={{ color: RUST }} aria-hidden="true" /></span>
                        <div className="min-w-0 flex-1">
                            <p className="font-display text-lg font-extrabold">{plural(overdue.length, 'cuota vencida', 'cuotas vencidas')}</p>
                            <p className="text-[13px] text-[#4B5A50]">Al {longDay(today)}</p>
                        </div>
                        {days > 0 && <span className="shrink-0 rounded-full bg-[#FBE9E5] px-3 py-1 text-[13px] font-bold" style={{ color: RUST }}>{overdue.length > 1 ? 'Hasta ' : ''}{plural(days, 'día', 'días')}</span>}
                    </div>
                    <div className="flex items-end justify-between gap-3">
                        <div>
                            <p className="text-[13px] text-[#4B5A50]">Total vencido</p>
                            <p className="font-display text-3xl font-extrabold">{fmtMoney2(due)}</p>
                        </div>
                        {known && (
                            <div className="text-right">
                                <p className="text-[13px] text-[#4B5A50]">Sin multa</p>
                                <p className="font-display text-lg font-extrabold">{fmtMoney2(base)}</p>
                            </div>
                        )}
                    </div>
                    <span className="flex items-center gap-3 rounded-2xl bg-[#FBE9E5] px-3.5 py-3" style={{ color: RUST }}>
                        <Calculator className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span className="flex-1"><b className="block">Multa incluida</b><span className="text-[13px]">Ver cálculo</span></span>
                        <b className="font-display text-lg">{known ? fmtMoney2(fine) : 'Consultar'}</b>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {stale
                        ? <p className="text-[13px] text-[#4B5A50]">Datos guardados. Actualiza antes de pagar.</p>
                        : growth > 0 && <p className="text-[13px] text-[#4B5A50]">Si sigue pendiente, mañana aumenta {fmtMoney2(growth)}.</p>}
                </Card>
            </button>
            {open && (
                <Sheet title="Cálculo de la multa" onClose={() => setOpen(false)}>
                    <p className="-mt-2 mb-3 text-[13px] text-[#4B5A50]">{account} · Al {longDay(today)}</p>
                    <div className="space-y-3">
                        {overdue.map((r) => (
                            <section key={r.period} className="space-y-3 rounded-2xl border border-[#E4E1D6] p-4">
                                <p className="flex items-center justify-between gap-2">
                                    <b className="font-display text-lg">Venció el {longDay(r.dueDay)}</b>
                                    <span className="rounded-full bg-[#FBE9E5] px-3 py-1 text-[13px] font-bold" style={{ color: RUST }}>{r.daysOverdue ? plural(r.daysOverdue, 'día', 'días') : 'Vencida'}</span>
                                </p>
                                {r.breakdown?.length ? (
                                    <>
                                        <p className="text-sm text-[#4B5A50]">{r.breakdown.some((step) => step.formula.includes('%')) ? 'El porcentaje se aplica al interés pendiente de la cuota.' : 'El grupo aplica un valor fijo por atraso.'}</p>
                                        <ol className="space-y-2.5">
                                            {r.breakdown.map((step, j) => (
                                                <li key={j} className="flex items-center gap-3">
                                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FBE9E5] text-sm font-bold" style={{ color: RUST }}>{j + 1}</span>
                                                    <span className="min-w-0 flex-1"><b className="block text-[15px]">{step.label}</b><span className="text-[13px] text-[#4B5A50]">{step.formula}</span></span>
                                                    <b className="font-display">{fmtMoney2(step.amount)}</b>
                                                </li>
                                            ))}
                                        </ol>
                                    </>
                                ) : (
                                    <p className="text-sm text-[#4B5A50]">{r.fine === 0 ? 'Esta cuota no tiene multa acumulada.' : 'Actualiza los datos para consultar la fórmula.'}</p>
                                )}
                                <p className="flex justify-between gap-2 rounded-xl bg-[#FBE9E5] px-3 py-2" style={{ color: RUST }}><b>Multa acumulada</b><b className="font-display">{fmtMoney2(r.fine ?? 0)}</b></p>
                                <Line label="Saldo sin multa" value={r.pending - (r.fine ?? 0)} />
                                <div className="border-t border-[#E4E1D6] pt-2"><Line label="Total vencido" value={r.pending} strong /></div>
                            </section>
                        ))}
                    </div>
                    <p className="mt-3 text-sm text-[#4B5A50]">
                        {stale ? 'Datos guardados. Actualiza antes de pagar.' : growth > 0 ? `Si sigue pendiente, la multa pasará de ${fmtMoney2(fine)} a ${fmtMoney2(fine + growth)} mañana.` : ''}
                    </p>
                </Sheet>
            )}
        </>
    );
}

type ChangeState = { status: string; months: number; total: number };
const STATUS_TEXT: Record<string, string> = {
    pending: 'En revisión por el administrador',
    approved: 'Aprobada · Falta registrar el cobro',
    extended: 'Plazo actualizado',
    settled: 'Liquidación registrada',
    rejected: 'Solicitud rechazada',
    reversed: 'Cobro anulado',
};

/** Liquidar hoy o ampliar el plazo de un préstamo: simulación y solicitud al administrador. */
export function LoanChange({ loan, loans, today, year, account, stale, closed }: {
    loan: MemberLoan; loans: MemberLoan[]; today: string; year: number; account: string; stale?: boolean; closed?: boolean;
}) {
    const [state, setState] = useState<ChangeState | null>(null);
    const [mode, setMode] = useState<'pay' | 'extend' | null>(null);
    const [choice, setChoice] = useState(0);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const done = loan.remaining <= 0;
    const active = !done && !closed;
    const path = `/api/user/loans/${encodeURIComponent(loan.id)}/change`;

    useEffect(() => {
        if (!active) return;
        let live = true;
        fetch(path, { cache: 'no-store' })
            .then((res) => (res.ok ? res.json() : null))
            .then((value) => { if (live) setState(value); })
            .catch(() => { if (live) setState(null); });
        return () => { live = false; };
    }, [path, active]);

    if (!active && (!state || state.status === 'none')) return null;
    const late = loanArrears([loan]);
    const plan = repaymentOptions(loan, loans, today, year);
    const legacy = loan.rate > 0 && !loan.interestTotal && loan.capitalTotal > loan.original;
    const waiting = state?.status === 'pending' || state?.status === 'approved';
    const extension = plan?.extensions[choice] ?? plan?.extensions[0];
    const change = mode === 'extend' && !!extension;
    const next = loan.installments.find((i) => i.status === 'overdue') ?? loan.installments.find((i) => i.status !== 'paid');

    const request = async () => {
        if (!plan || busy || waiting || stale) return;
        setBusy(true);
        setFailed(false);
        try {
            const res = await fetch(path, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    months: change && extension ? extension.months : 0,
                    total: toCents(change && extension ? extension.total : plan.payoff),
                    interest: toCents(change && extension ? extension.interest : plan.retained),
                    waived: change ? 0 : toCents(plan.waived),
                }),
            });
            if (!res.ok) throw new Error();
            setState(await res.json());
            setMode(null);
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card className="space-y-3">
            <Eyebrow>Pagar antes o cambiar el plazo</Eyebrow>
            {state && state.status !== 'none' && (
                <div className="rounded-2xl bg-[#F5ECD3] px-4 py-3">
                    <p className="font-bold">{state.months ? `Ampliación a ${state.months} cuotas` : 'Liquidación'} · {fmtMoney2(state.total / 100)}</p>
                    <p className="text-sm text-[#4B5A50]">{STATUS_TEXT[state.status] ?? ''}</p>
                </div>
            )}
            {active && !waiting && (!plan || legacy ? (
                <p className="text-sm text-[#4B5A50]">
                    {late.count
                        ? 'Ponte al día con las cuotas vencidas para simular un cambio de plazo o una liquidación.'
                        : 'Solicita una revisión del saldo antes de cambiar el plazo o liquidar.'}
                </p>
            ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                    <button type="button" onClick={() => { setFailed(false); setMode('pay'); }} className="press min-h-12 flex-1 rounded-2xl bg-[#1E4D2B] px-4 font-bold text-white">Simular pago anticipado</button>
                    {plan.extensions.length > 0
                        ? <button type="button" onClick={() => { setChoice(0); setFailed(false); setMode('extend'); }} className="press min-h-12 flex-1 rounded-2xl border border-[#1E4D2B] px-4 font-bold text-[#1E4D2B]">Comparar plazos</button>
                        : <p className="text-[13px] text-[#4B5A50] sm:self-center">Sin ampliaciones disponibles dentro de este ciclo y calendario.</p>}
                </div>
            ))}

            {mode && plan && active && (
                <Sheet title={change ? 'Ampliar el plazo' : 'Liquidar hoy'} onClose={() => { setMode(null); setFailed(false); }}>
                    <p className="-mt-2 mb-3 text-[13px] text-[#4B5A50]">{account} · Simulación</p>
                    <div className="space-y-3">
                        {plan.extensions.length > 0 && (
                            <Segmented label="Liquidar o ampliar" value={mode} onChange={setMode} options={[{ value: 'pay', label: 'Liquidar' }, { value: 'extend', label: 'Ampliar' }]} />
                        )}
                        {change && extension && (
                            <>
                                <p className="font-bold">Cuotas restantes</p>
                                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cuotas restantes">
                                    {plan.extensions.map((p, i) => (
                                        <button key={p.months} type="button" role="radio" aria-checked={i === choice} onClick={() => setChoice(i)} className={`press h-12 min-w-12 rounded-2xl px-3 font-bold ${i === choice ? 'bg-[#1E4D2B] text-white' : 'bg-[#F6F5F0] text-[#13251A]'}`}>{p.months}</button>
                                    ))}
                                </div>
                                <p className="text-sm text-[#4B5A50]">Hasta {periodName(extension.rows[extension.months - 1].period)} · Interés mensual sobre el monto original.</p>
                            </>
                        )}
                        <div className="space-y-1 rounded-[20px] bg-[#F5ECD3] p-4">
                            <p className="font-bold">{change ? 'Interés adicional' : 'Posible ahorro en intereses'}</p>
                            <p><BigMoney value={change ? (extension?.extra ?? 0) : plan.waived} className="text-[34px]" /></p>
                            <p className="text-sm text-[#4B5A50]">
                                {change && extension && next
                                    ? `La próxima cuota pasa de ${fmtMoney2(next.pending)} a ${fmtMoney2(extension.rows[0].capital + extension.rows[0].interest)}.`
                                    : 'Se conservan intereses hasta el mes actual. Solo se descuentan meses futuros si el grupo lo aprueba.'}
                            </p>
                        </div>
                        <Line label="Saldo actual" value={loan.remaining} />
                        <Line label="Capital pendiente" value={loan.capitalLeft} />
                        <Line label="Interés por pagar" value={change ? (extension?.interest ?? 0) : plan.retained} />
                        <Line label={change ? 'Nuevo total' : 'Total para liquidar'} value={change ? (extension?.total ?? 0) : plan.payoff} strong />
                        {change && extension?.rows.map((r) => (
                            <p key={r.period} className="flex justify-between gap-3 text-sm"><span className="capitalize text-[#4B5A50]">{periodName(r.period)}</span><b>{fmtMoney2(r.capital + r.interest)}</b></p>
                        ))}
                        <p className="text-[13px] text-[#4B5A50]">Sin multas. Puede cambiar el reparto anual de intereses. La ampliación se aplica al aprobarla el administrador. El descuento requiere aprobación y cobro confirmado.</p>
                        {stale
                            ? <p className="text-sm font-bold text-[#C2412D]">Actualiza los saldos en línea para solicitar una revisión.</p>
                            : <button type="button" disabled={busy} onClick={request} className="press min-h-12 w-full rounded-2xl bg-[#1E4D2B] px-4 font-bold text-white disabled:opacity-60">{busy ? 'Enviando…' : 'Enviar solicitud al administrador'}</button>}
                        {failed && <p role="alert" className="text-sm font-bold text-[#C2412D]">No se confirmó la solicitud. Actualiza el saldo y revisa su estado.</p>}
                    </div>
                </Sheet>
            )}
        </Card>
    );
}
