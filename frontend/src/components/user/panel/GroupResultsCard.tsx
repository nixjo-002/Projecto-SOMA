"use client";

import { useState } from 'react';
import { ChevronDown, Store, TrendingUp } from 'lucide-react';
import { BigMoney, Card, Eyebrow, Hero } from './ui';
import { fmtMoney2 } from '@/lib/memberFinance';
import { loanShare, monthBars, monthName, type GroupResults } from '@/lib/groupResults';

const ASOF = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

function Lines({ rows }: { rows: [string, string][] }) {
    return (
        <dl className="mt-2 divide-y divide-[#EFEDE6]">
            {rows.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <dt className="text-[#4B5A50]">{label}</dt>
                    <dd className="font-bold tabular-nums text-[#13251A]">{value}</dd>
                </div>
            ))}
        </dl>
    );
}

// «Resultados del grupo» (igual que en la app): cuánto entró al grupo en el ciclo, mes a mes,
// qué rindieron los préstamos y las actividades y cuánto capital está trabajando hoy.
export default function GroupResultsCard({ data }: { data: GroupResults }) {
    const [month, setMonth] = useState('');
    const [open, setOpen] = useState<'' | 'interest' | 'gain'>('');
    const [sources, setSources] = useState(false);
    const bars = monthBars(data.months);
    const selected = bars.find((b) => b.period === month);
    const hasInflows = bars.some((b) => b.amount > 0);
    const { loans: l, activities: a, sources: s } = data;
    const tiles = [
        { key: 'interest' as const, icon: TrendingUp, label: 'Intereses cobrados', value: l.interest },
        { key: 'gain' as const, icon: Store, label: 'Utilidad de actividades', value: a.gain },
    ];

    return (
        <section aria-labelledby="group-results" className="space-y-3">
            <Hero>
                <div className="flex items-baseline justify-between gap-3">
                    <p id="group-results" className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#C9A24A]">Entradas del grupo</p>
                    <span className="text-sm text-[#CFE0D2]">{data.year}</span>
                </div>
                <BigMoney value={data.inflows} className="mt-2 block text-[40px]" />
                {hasInflows ? (
                    <>
                        <div className="mt-4 flex h-24 items-end gap-1" role="group" aria-label="Entradas por mes">
                            {bars.map((b) => {
                                const active = b.period === month;
                                return (
                                    <button
                                        key={b.period}
                                        type="button"
                                        aria-pressed={active}
                                        aria-label={`${b.label}: ${fmtMoney2(b.amount)}`}
                                        onClick={() => setMonth(active ? '' : b.period)}
                                        className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                                    >
                                        <span
                                            className={`grow-in w-[70%] rounded-md ${active ? 'bg-[#E8CF8E]' : b.amount > 0 ? 'bg-[#BDE5C9]' : 'bg-white/25'}`}
                                            style={{ height: `${Math.max(b.height * 0.7, 3)}%` }}
                                        />
                                        <span className={`text-xs font-bold ${active ? 'text-[#E8CF8E]' : 'text-white'}`}>{b.initial}</span>
                                    </button>
                                );
                            })}
                        </div>
                        <p className="mt-2 min-h-6 text-sm text-[#CFE0D2]" aria-live="polite">
                            {selected ? <>{selected.label}: <strong className="text-white">{fmtMoney2(selected.amount)}</strong></> : 'Toca un mes para ver sus entradas.'}
                        </p>
                    </>
                ) : (
                    <p className="mt-3 text-sm text-[#CFE0D2]">El gráfico mensual aparecerá con el primer ingreso.</p>
                )}
            </Hero>

            <div className="grid grid-cols-2 gap-3">
                {tiles.map((t) => {
                    const Icon = t.icon;
                    const active = open === t.key;
                    return (
                        <button
                            key={t.key}
                            type="button"
                            aria-expanded={active}
                            onClick={() => setOpen(active ? '' : t.key)}
                            className={`press rounded-[22px] p-4 text-left shadow-[0_1px_0_rgba(19,37,26,0.06),0_8px_20px_-12px_rgba(19,37,26,0.25)] ${active ? 'bg-[#F5ECD3]' : 'bg-white'}`}
                        >
                            <span className="flex items-center justify-between">
                                <Icon className="h-5 w-5 text-[#1E4D2B]" aria-hidden="true" />
                                <ChevronDown className={`h-4 w-4 text-[#4B5A50] transition-transform ${active ? 'rotate-180' : ''}`} aria-hidden="true" />
                            </span>
                            <span className="mt-2 block text-[13px] font-semibold text-[#4B5A50]">{t.label}</span>
                            <span className="mt-1 block font-display text-xl font-extrabold tabular-nums text-[#13251A]">{fmtMoney2(t.value)}</span>
                        </button>
                    );
                })}
            </div>

            {open === 'interest' && (
                <Card className="animate-in fade-in">
                    <Eyebrow>Intereses de préstamos</Eyebrow>
                    <Lines rows={[['Cobrados', fmtMoney2(l.interest)], ['Por cobrar', fmtMoney2(l.expected)]]} />
                    <p className="mt-2 text-[13px] leading-relaxed text-[#4B5A50]">No incluyen multas. Algunos cobros pueden venir de traspasos internos: no los sumes a las entradas.</p>
                </Card>
            )}
            {open === 'gain' && (
                <Card className="animate-in fade-in">
                    <Eyebrow>Actividades · {a.count}</Eyebrow>
                    <Lines rows={[
                        ['Invertido', fmtMoney2(a.invested)],
                        ['Recuperado', fmtMoney2(a.recovered)],
                        ['Por recuperar', fmtMoney2(a.exposed)],
                        ...(a.loss > 0 ? [['Sin recuperar al cerrar', fmtMoney2(a.loss)] as [string, string]] : []),
                        ['Utilidad', fmtMoney2(a.gain)],
                    ]} />
                    <p className="mt-2 text-[13px] leading-relaxed text-[#4B5A50]">Cada actividad recupera primero lo que costó. Solo lo que sobra es utilidad.</p>
                </Card>
            )}

            <Card>
                <Eyebrow>Capital trabajando</Eyebrow>
                <BigMoney value={data.inUse ?? 0} className="mt-1 block text-[32px] text-[#13251A]" />
                {(data.inUse ?? 0) > 0 && (
                    <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-[#C9A24A]" aria-hidden="true">
                        <span className="grow-in h-full bg-[#1E4D2B]" style={{ width: `${loanShare(data)}%` }} />
                    </div>
                )}
                <ul className="mt-3 space-y-1.5 text-sm">
                    <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#1E4D2B]" aria-hidden="true" /><span className="flex-1 text-[#4B5A50]">En préstamos</span><span className="font-bold tabular-nums">{fmtMoney2(l.pending)}</span></li>
                    <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#C9A24A]" aria-hidden="true" /><span className="flex-1 text-[#4B5A50]">En actividades abiertas</span><span className="font-bold tabular-nums">{fmtMoney2(a.exposed)}</span></li>
                </ul>
                <Lines rows={[
                    ['Préstamos del ciclo', String(l.count)],
                    ['Total prestado', fmtMoney2(l.lent)],
                    ['Capital ya devuelto', fmtMoney2(l.returned)],
                ]} />
                <p className="mt-2 text-[13px] leading-relaxed text-[#4B5A50]">El capital devuelto puede volver a prestarse durante el ciclo.</p>
            </Card>

            <Card className="!py-2">
                <button type="button" aria-expanded={sources} onClick={() => setSources(!sources)} className="flex min-h-11 w-full items-center justify-between py-2 text-left">
                    <span className="text-sm font-extrabold text-[#13251A]">De dónde vino el dinero</span>
                    <ChevronDown className={`h-4 w-4 text-[#4B5A50] transition-transform ${sources ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {sources && (
                    <div className="pb-3">
                        <Lines rows={[
                            ['Pagos de los socios', fmtMoney2(s.vouchers)],
                            ['Ventas de actividades', fmtMoney2(s.sales)],
                            ['Otros ingresos', fmtMoney2(s.movements)],
                            ['Reintegros de egresos', fmtMoney2(s.repayments)],
                        ]} />
                        <Lines rows={data.months.filter((m) => m.amount > 0).map((m) => [monthName(m.period), fmtMoney2(m.amount)])} />
                        <p className="mt-2 text-[13px] leading-relaxed text-[#4B5A50]">Incluye las cuotas de gestión. Lo que entró en el año no es lo que hay hoy en caja.</p>
                    </div>
                )}
                <p className="pb-2 text-xs text-[#4B5A50]">Datos al {ASOF.format(new Date(data.asOf))}</p>
            </Card>
        </section>
    );
}
