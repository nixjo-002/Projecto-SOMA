"use client";

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { BigMoney, Card, Eyebrow, Hero } from './ui';
import { fmtMoney2 } from '@/lib/memberFinance';
import { basisText, closingParts, closingStatus, type MemberClosing } from '@/lib/memberClosing';

// «Tu cierre estimado» (como «Mi cierre» de la app): lo que el socio podría recibir en
// diciembre si se pagan las cuotas y préstamos pendientes, con de dónde sale y cómo influyen
// sus intereses en el reparto. Todo lo calcula el backend; desaparece cuando el cierre se
// aprueba (entonces manda «Tu cierre del año» con los montos congelados).
export default function MemberClosingCard({ data, year, hasAgasajo }: { data: Extract<MemberClosing, { available: true }>; year: number; hasAgasajo: boolean }) {
    const [open, setOpen] = useState(false);
    const parts = closingParts(data);
    const status = closingStatus(data, fmtMoney2);
    return (
        <section aria-labelledby="closing-estimate" className="space-y-3">
            <Hero>
                <p id="closing-estimate" className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#C9A24A]">Diciembre de {year} · tu cierre estimado</p>
                <p className="mt-2 text-sm text-[#CFE0D2]">Podrías recibir</p>
                <BigMoney value={data.total} className="mt-1 block text-[40px]" />
                <p className="mt-2 text-sm text-[#CFE0D2]">
                    {data.pending > 0 ? `Incluye ${fmtMoney2(data.pending)} en aportes que todavía faltan por pagar.` : 'Estimación sujeta al cierre del grupo.'}
                </p>
                {parts.length > 0 && (
                    <>
                        <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                            {parts.map((p) => <span key={p.key} className="grow-in h-full" style={{ flex: p.amount, background: p.key === 'fee' ? '#BDE5C9' : p.color }} />)}
                        </div>
                        <ul className="mt-3 space-y-1.5 text-sm">
                            {parts.map((p) => (
                                <li key={p.key} className="flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.key === 'fee' ? '#BDE5C9' : p.color }} aria-hidden="true" />
                                    <span className="flex-1 text-[#E3EDE5]">{p.label}</span>
                                    <span className="font-bold tabular-nums text-white">{fmtMoney2(p.amount)}</span>
                                </li>
                            ))}
                        </ul>
                        {!data.refund && hasAgasajo && <p className="mt-2 text-xs text-[#CFE0D2]">Esta estimación no incluye la devolución del agasajo.</p>}
                    </>
                )}
            </Hero>

            <Card tone={status.tone === 'warn' ? 'warn' : 'plain'}>
                <p className="font-display text-lg font-extrabold text-[#13251A]">{status.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#4B5A50]">{status.text}</p>
                <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 flex min-h-11 w-full items-center justify-between text-left text-sm font-extrabold text-[#1E4D2B]">
                    ¿Cómo se calcula?
                    <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                    <div className="animate-in fade-in space-y-2 text-sm leading-relaxed text-[#4B5A50]">
                        {data.attributed > 0 && (
                            <>
                                <p>Por tus aportes te corresponderían {fmtMoney2(data.attributed)} de intereses antes de aplicar las reglas. Para recibir la parte completa, el grupo pide que tus préstamos generen al menos el {data.thresholdPercent} % de esa cifra en intereses.</p>
                                <dl className="divide-y divide-[#EFEDE6] rounded-2xl bg-white/70 px-3">
                                    {([['Meta estimada', data.goal], ['Intereses que ya pagaste', data.ownPaid], ['Intereses por pagar', data.ownPending]] as const).map(([label, value]) => (
                                        <div key={label} className="flex justify-between gap-3 py-2"><dt>{label}</dt><dd className="font-bold tabular-nums text-[#13251A]">{fmtMoney2(value)}</dd></div>
                                    ))}
                                </dl>
                                {data.gap > 0 && <p>Si pagas lo pendiente, faltarían {fmtMoney2(data.gap)} para alcanzar la meta.</p>}
                            </>
                        )}
                        <Eyebrow className="pt-1">Supuestos</Eyebrow>
                        <p>Se supone que se pagan las cuotas y préstamos pendientes. {basisText(data.basis)} Las actividades se valoran según lo recuperado hasta hoy. No se incluyen premios futuros. El valor final puede cambiar.</p>
                    </div>
                )}
            </Card>
        </section>
    );
}
