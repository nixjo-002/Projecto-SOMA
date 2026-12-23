"use client";

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { fmtMoney2 } from '@/lib/memberFinance';
import { lazyComponent } from '@/components/ui/lazyComponent';
import {
    durationWords, percent, shortDay, WEEK_SERIES, weekScale, weekSegments,
    type ReceiptDashboardData,
} from '@/lib/receiptDashboard';

const ReasonCasesSheet = lazyComponent(() => import('./ReasonCasesSheet'));

const FOREST = '#1E4D2B';
const GOLD = '#C9A24A';
const WAIT = '#C2412D';

function Panel({ title, subtitle, children, className = '' }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
    return (
        <section className={`rounded-[26px] bg-white p-5 shadow-[0_1px_2px_rgba(19,37,26,0.06),0_8px_24px_-12px_rgba(19,37,26,0.18)] sm:p-6 ${className}`}>
            <h2 className="font-display text-lg font-extrabold text-[#13251A]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-[#4B5A50]">{subtitle}</p>}
            <div className="mt-4">{children}</div>
        </section>
    );
}

/** Tablero de comprobantes (docs/tablero-de-comprobantes.md). Solo dibuja lo que manda el backend. */
export default function ReceiptDashboard({ data }: { data: ReceiptDashboardData }) {
    const t = data.totals;
    const registered = t.auto + t.manual;
    const waiting = t.pending + t.unidentified;
    const scale = weekScale(data.byWeek);
    const reasonMax = Math.max(1, ...data.reasons.map((r) => r.manual + r.pending));
    const [openReason, setOpenReason] = useState<{ code: string; label: string } | null>(null);

    return (
        <div className="space-y-4">
            {/* Lo principal: cuánto se registra solo. */}
            <section className="relative overflow-hidden rounded-[26px] p-5 text-white sm:p-7" style={{ background: FOREST }}>
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: `radial-gradient(${GOLD} 1px, transparent 1px)`, backgroundSize: '14px 14px' }} />
                <div className="relative flex flex-wrap items-end gap-x-10 gap-y-5">
                    <div className="min-w-[12rem]">
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#E7D3A0]">Se registraron solos</p>
                        <p className="font-display text-6xl font-extrabold leading-none tabular-nums">
                            {t.autoShare === null ? '—' : `${Math.round(t.autoShare * 100)}%`}
                        </p>
                        <p className="mt-2 text-sm text-[#D9E4DC]">
                            {registered > 0
                                ? `${t.auto} de ${registered} ${registered === 1 ? 'pago registrado' : 'pagos registrados'} · ${fmtMoney2(t.autoAmount)} sin tocar nada`
                                : 'Todavía no hay pagos registrados en este periodo.'}
                        </p>
                    </div>
                    <dl className="grid min-w-[16rem] flex-1 grid-cols-2 gap-3 xl:grid-cols-4">
                        {[
                            ['Recibidos', String(t.received)],
                            ['A mano', String(t.manual)],
                            ['Esperando', String(waiting)],
                            ['Descartados', String(t.dismissed)],
                        ].map(([label, value]) => (
                            <div key={label} className="rounded-2xl bg-white/10 px-3 py-2.5">
                                <dt className="text-[12px] font-bold text-[#D9E4DC]">{label}</dt>
                                <dd className="font-display text-2xl font-extrabold tabular-nums">{value}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>

            <Panel title="Semana a semana" subtitle={`Del ${shortDay(data.from)} al ${shortDay(data.to)}. Cada barra es una semana (de lunes a domingo).`}>
                <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-[#4B5A50]" aria-label="Colores">
                    {WEEK_SERIES.map((s) => (
                        <li key={s.key} className="flex items-center gap-1.5">
                            <span aria-hidden="true" className="h-3 w-3 rounded-[4px]" style={{ background: s.color }} />{s.label}
                        </li>
                    ))}
                </ul>
                <div className="flex h-48 items-end gap-1.5 sm:gap-2.5" role="list" aria-label="Comprobantes por semana">
                    {data.byWeek.map((week) => {
                        const seg = weekSegments(week);
                        const total = seg.auto + seg.manual + seg.waiting + seg.dismissed;
                        const description = `Semana del ${shortDay(week.start)}: ${total} recibidos, ${seg.auto} solos, ${seg.manual} a mano, ${seg.waiting} esperando, ${seg.dismissed} descartados`;
                        return (
                            <div key={week.start} role="listitem" aria-label={description} title={description} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                                <span className="mb-1 text-center text-[11px] font-bold tabular-nums text-[#4B5A50]">{total || ''}</span>
                                <div className="jar-fill flex flex-col-reverse overflow-hidden rounded-t-lg" style={{ height: `${(total / scale) * 100}%`, transformOrigin: 'bottom' }}>
                                    {WEEK_SERIES.map((s) => seg[s.key] > 0 && (
                                        <span key={s.key} style={{ height: `${(seg[s.key] / total) * 100}%`, background: s.color }} className="block min-h-[3px]" />
                                    ))}
                                </div>
                                {total === 0 && <span className="block h-[3px] rounded bg-[#EAE7DD]" />}
                            </div>
                        );
                    })}
                </div>
                <div className="mt-2 flex gap-1.5 sm:gap-2.5" aria-hidden="true">
                    {data.byWeek.map((week, i) => (
                        <span key={week.start} className="min-w-0 flex-1 whitespace-nowrap text-center text-[11px] text-[#6B7A70]">
                            {(data.byWeek.length - 1 - i) % Math.ceil(data.byWeek.length / 6) === 0 ? shortDay(week.start) : ''}
                        </span>
                    ))}
                </div>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-stretch">
                <Panel title="Por qué no se registraron solos" subtitle="Los que hubo que registrar a mano y los que siguen esperando. Toca un motivo para ver sus comprobantes.">
                    {data.reasons.length === 0 ? (
                        <p className="text-sm font-semibold" style={{ color: FOREST }}>Todos los pagos de este periodo se registraron solos.</p>
                    ) : (
                        <ul className="space-y-3">
                            {data.reasons.map((r) => (
                                <li key={r.code}>
                                    <button
                                        type="button"
                                        onClick={() => setOpenReason({ code: r.code, label: r.label })}
                                        className="press -mx-2 block w-[calc(100%+1rem)] rounded-2xl px-2 py-1.5 text-left transition-colors hover:bg-[#F6F5F0]"
                                    >
                                        <div className="flex items-baseline justify-between gap-3 text-sm">
                                            <span className="font-semibold text-[#13251A]">{r.label}</span>
                                            <span className="flex shrink-0 items-center gap-1 font-display font-extrabold tabular-nums text-[#13251A]">
                                                {r.manual + r.pending}
                                                <ChevronRight className="h-4 w-4 text-[#6B7A70]" aria-hidden="true" />
                                            </span>
                                        </div>
                                        <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-[#F1EFE8]" aria-hidden="true">
                                            <span className="grow-in" style={{ width: `${(r.manual / reasonMax) * 100}%`, background: GOLD }} />
                                            <span className="grow-in" style={{ width: `${(r.pending / reasonMax) * 100}%`, background: WAIT }} />
                                        </div>
                                        {r.pending > 0 && <p className="mt-0.5 text-[12px] font-semibold" style={{ color: WAIT }}>{r.pending} {r.pending === 1 ? 'sigue esperando' : 'siguen esperando'}</p>}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>

                <Panel title="Cuánto tardan" subtitle="Desde que llega el comprobante hasta que el pago queda registrado (la mitad tarda menos).">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between rounded-2xl bg-[#EEF4EF] px-4 py-3">
                            <span className="text-sm font-bold" style={{ color: FOREST }}>Solo</span>
                            <span className="font-display text-2xl font-extrabold tabular-nums" style={{ color: FOREST }}>{durationWords(data.timing.autoMinutes)}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-2xl bg-[#FBF7EC] px-4 py-3">
                            <span className="text-sm font-bold text-[#6B5414]">A mano</span>
                            <span className="font-display text-2xl font-extrabold tabular-nums text-[#6B5414]">{durationWords(data.timing.manualMinutes)}</span>
                        </div>
                        {data.timing.oldestPendingHours !== null ? (
                            <div className="flex items-center justify-between rounded-2xl bg-[#FDF0EE] px-4 py-3">
                                <span className="text-sm font-bold" style={{ color: WAIT }}>El que más espera</span>
                                <span className="font-display text-2xl font-extrabold tabular-nums" style={{ color: WAIT }}>{durationWords(data.timing.oldestPendingHours * 60)}</span>
                            </div>
                        ) : (
                            <p className="px-1 text-sm font-semibold" style={{ color: FOREST }}>No hay comprobantes esperando.</p>
                        )}
                    </div>
                </Panel>
            </div>

            {data.byGroup.length > 0 && (
                <Panel title="Por grupo" subtitle="Los repetidos y los que no eran pagos no cuentan aquí.">
                    <ul className="divide-y divide-[#EFEDE6]">
                        {data.byGroup.map((g) => (
                            <li key={g.groupId ?? 'none'} className="py-3 first:pt-0 last:pb-0">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                                    <span className="font-semibold text-[#13251A]">{g.name}</span>
                                    <span className="text-sm tabular-nums text-[#4B5A50]">
                                        {g.received} · <b style={{ color: FOREST }}>{percent(g.auto, g.auto + g.manual)}% solos</b>
                                        {g.pending > 0 && <> · <b style={{ color: WAIT }}>{g.pending} esperando</b></>}
                                    </span>
                                </div>
                                <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-[#F1EFE8]" aria-hidden="true">
                                    <span className="grow-in" style={{ width: `${percent(g.auto, g.received)}%`, background: FOREST }} />
                                    <span className="grow-in" style={{ width: `${percent(g.manual, g.received)}%`, background: GOLD }} />
                                    <span className="grow-in" style={{ width: `${percent(g.pending, g.received)}%`, background: WAIT }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                </Panel>
            )}
            {openReason && <ReasonCasesSheet reason={openReason} weeks={data.weeks} onClose={() => setOpenReason(null)} />}
        </div>
    );
}
