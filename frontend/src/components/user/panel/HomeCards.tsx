"use client";

import { useId, useState } from 'react';
import { roundMoney } from '@/utils/money';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, TrendingUp } from 'lucide-react';
import { JAR_PATH } from '@/components/capital/visuals';
import { fmtMoney2, type LoanView } from '@/lib/memberFinance';
import { daysUntil, dueComposition, longDay, summarizeLoan, type DueSummary, type SavingsGoal } from '@/lib/memberPanel';
import { BigMoney, Card, Eyebrow } from './ui';
import { SomaMascot } from '@/components/ui/SomaMascot';
import type { JanuaryBlock } from '@/lib/memberJanuary';
import { FineLink } from './FineLink';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Tonos claros de cuota y agasajo sobre el verde bosque (los oscuros no se leen ahí).
const ON_FOREST = { fee: '#5DBB85', agasajo: '#C7A6E3', paid: '#C9A24A', overdue: '#E27A62', empty: 'rgba(246,245,240,0.22)' };

/** La vasija de la marca llenándose con lo ahorrado: cuota abajo, agasajo encima. */
function SavingsJar({ fee, agasajo, target, pct }: { fee: number; agasajo: number; target: number; pct: number }) {
    const id = useId().replace(/:/g, '');
    const bottom = 192;
    const capacity = 142; // de y=50 (cuello) a y=192 (base)
    const scale = target > 0 ? capacity / target : 0;
    const feeH = Math.min(capacity, fee * scale);
    const agH = Math.min(capacity - feeH, agasajo * scale);
    const top = bottom - feeH - agH;
    return (
        <svg role="img" aria-label={`Vasija llena al ${pct} por ciento`} width="88" height="110" viewBox="0 0 160 200" className="shrink-0">
            <defs><clipPath id={`sj-${id}`}><path d={JAR_PATH} /></clipPath></defs>
            <g clipPath={`url(#sj-${id})`}>
                <rect x="0" y="36" width="160" height="160" fill="#16402A" />
                <g className="jar-fill" style={{ transformOrigin: '80px 192px' }}>
                    {feeH > 0 && <rect x="0" y={bottom - feeH} width="160" height={feeH + 1} fill={ON_FOREST.fee} />}
                    {agH > 0 && <rect x="0" y={bottom - feeH - agH} width="160" height={agH + 0.5} fill={ON_FOREST.agasajo} />}
                    {feeH + agH > 2 && <path d={`M0 ${top} Q40 ${top - 6} 80 ${top} T160 ${top} V${top + 5} H0Z`} fill="#F6F5F0" opacity="0.25" />}
                </g>
            </g>
            <path d={JAR_PATH} fill="none" stroke="#F6F5F0" strokeWidth="3" />
            <rect x="46" y="28" width="68" height="10" rx="5" fill="#F6F5F0" />
            <text x="80" y="140" textAnchor="middle" className="font-display" fontWeight="800" fontSize="30" fill={pct >= 45 ? '#10301B' : '#F6F5F0'}>{pct}%</text>
        </svg>
    );
}

/** Encabezado de cada pantalla del grupo, como en la app: «CICLO 2026» y el nombre. */
export function GroupHeading({ eyebrow, title, action }: { eyebrow: string; title: string; action?: React.ReactNode }) {
    return (
        <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
                <Eyebrow className="!text-[13px] !tracking-[0.12em]">{eyebrow}</Eyebrow>
                <h1 className="mt-0.5 font-display text-[26px] font-extrabold leading-tight tracking-tight text-[#13251A] md:text-3xl">{title}</h1>
            </div>
            {action}
        </div>
    );
}

export function Dot({ color }: { color: string }) {
    return <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

/** Fila que abre y cierra un detalle («Ver desglose»), como en la app. */
export function Details({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
    const [open, setOpen] = useState(false);
    return (
        <div className={className}>
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press flex min-h-12 w-full items-center gap-2 text-left">
                <span className="flex-1 text-base font-semibold text-[#1E4D2B]">{label}</span>
                <ChevronDown className={`h-5 w-5 text-[#1E4D2B] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open && <div className="animate-in fade-in space-y-2.5 pb-1">{children}</div>}
        </div>
    );
}

/** Inicio, arriba si debe algo: el total atrasado con su multa, cuánto sube y su desglose. */
export function OverdueCard({ due, fineGrowth, pagosHref, config, today }: { due: DueSummary; fineGrowth: number; pagosHref: string; config?: unknown; today?: string }) {
    const overdueGroup = due.groups.find((g) => g.overdue);
    if (!overdueGroup || due.overdueTotal <= 0) return null;
    const parts = dueComposition(overdueGroup.lines);
    return (
        <Card className="space-y-1.5 border border-[#F2C4BC] !shadow-none">
            <Link href={pagosHref} className="press block rounded-2xl" aria-label={`Pago atrasado de ${fmtMoney2(due.overdueTotal)}. Abrir pagos atrasados`}>
                <span className="flex items-center gap-2">
                    <AlertCircle className="h-[22px] w-[22px] shrink-0 fill-[#B42318] text-white" aria-hidden="true" />
                    <span className="flex-1 text-base font-semibold text-[#B42318]">Pago atrasado</span>
                    <ChevronRight className="h-5 w-5 text-[#4B5A50]" aria-hidden="true" />
                </span>
                <span className="mt-1 block text-[#13251A]"><BigMoney value={due.overdueTotal} className="text-[36px]" /></span>
                {due.overdueFines > 0 && <span className="mt-1 block text-[15px] text-[#4B5A50]">Incluye {fmtMoney2(due.overdueFines)} de multa</span>}
            </Link>
            {/* Como la app (FineSummary): cada multa con su cálculo. */}
            {today && due.overdueFines > 0 && (
                <div className="space-y-1.5 pt-1">
                    <p className="flex justify-between gap-3 text-[15px]"><span className="text-[#4B5A50]">Saldo sin multas</span><b className="font-semibold text-[#13251A]">{fmtMoney2(roundMoney(due.overdueTotal - due.overdueFines))}</b></p>
                    {overdueGroup.lines.filter((l) => l.fine > 0).map((l) => <FineLink key={l.id} line={l} config={config} today={today} titled />)}
                </div>
            )}
            {fineGrowth > 0 && (
                <p className="flex items-center gap-2 rounded-[14px] bg-[#FDECEA] p-2.5 text-sm font-bold text-[#B42318]">
                    <TrendingUp className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    La multa sube {fmtMoney2(fineGrowth)} cada día
                </p>
            )}
            {parts.length > 0 && (
                <Details label="Ver desglose">
                    {parts.map((p) => (
                        <p key={p.key} className="flex items-center gap-2.5 text-[15px]">
                            <Dot color={p.color} />
                            <span className="flex-1 text-[#4B5A50]">{p.label}</span>
                            <b className="font-semibold text-[#13251A]">{fmtMoney2(p.amount)}</b>
                        </p>
                    ))}
                </Details>
            )}
        </Card>
    );
}

/** «Tu ahorro»: lo ahorrado del ciclo con la vasija de la marca. */
export function SavingsHero({ goal, cuotas, agasajo, label = 'Tu ahorro' }: {
    goal: SavingsGoal; cuotas: number; agasajo: number; label?: string;
}) {
    // Gestión cubierta con su ahorro (docs/pago-de-gestion.md): ese dinero ya se entregó a la
    // administración y vuelve cuando paga la gestión.
    const covered = goal.adminFeeCovered;
    const feeShown = Math.max(0, roundMoney(cuotas - (covered?.fee ?? 0)));
    const agasajoShown = Math.max(0, roundMoney(agasajo - (covered?.agasajo ?? 0)));
    return (
        <section className="rounded-[26px] bg-[#1E4D2B] p-5 text-[#F6F5F0]">
            <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-[#C9A24A]">{label}</p>
                    <p className="mt-1"><BigMoney value={goal.saved} className="text-[38px]" /></p>
                    {goal.target > 0 && <p className="mt-1.5 text-[15px] text-white/85">Meta de {fmtMoney2(goal.target)}</p>}
                </div>
                {goal.target > 0 && <SavingsJar fee={feeShown} agasajo={agasajoShown} target={goal.target} pct={goal.pct} />}
            </div>
            {agasajoShown > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/90">
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: ON_FOREST.fee }} />Cuotas {fmtMoney2(feeShown)}</span>
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: ON_FOREST.agasajo }} />Agasajo {fmtMoney2(agasajoShown)}</span>
                </p>
            )}
            {covered && (
                <p className="mt-2 text-xs leading-snug text-[#F1DFAE]">
                    −{fmtMoney2(covered.total)} cubren tu cuota de gestión pendiente. Cuando la pagues, vuelven a tu ahorro.
                </p>
            )}
        </section>
    );
}

/** El próximo vencimiento como una hoja de calendario, con cuánto falta para la fecha. */
export function NextPayment({ due, today, pagosHref, label = 'Tu próximo pago' }: { due: DueSummary; today: string; pagosHref: string; label?: string }) {
    const next = due.next;
    if (!next) return null;
    const days = daysUntil(next.dueDay, today);
    const month = Number(next.dueDay.slice(5, 7)) - 1;
    const soon = days <= 3;
    return (
        <Link href={pagosHref} className="press block rounded-[26px]">
            <Card className="space-y-2.5">
                <Eyebrow>{label}</Eyebrow>
                <div className="flex items-center gap-4">
                    <span className="w-[72px] shrink-0 overflow-hidden rounded-[18px] border border-[#E4E1D6] text-center">
                        <span className="block bg-[#1E4D2B] py-1 text-[13px] font-extrabold uppercase text-white">{MONTH_SHORT[month]}</span>
                        <span className="block py-1.5 font-display text-[30px] font-extrabold leading-tight text-[#13251A]">{Number(next.dueDay.slice(8, 10))}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-[#13251A]"><BigMoney value={next.total} className="text-[32px]" /></span>
                        <span className="mt-0.5 block text-[15px] text-[#4B5A50]">Vence el {longDay(next.dueDay, today)}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-2">
                            {days >= 0 && (
                                <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${soon ? 'bg-[#FDECEA] text-[#B42318]' : 'bg-[#F5ECD3] text-[#7A5B14]'}`}>
                                    {days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`}
                                </span>
                            )}
                            <span className="text-[13px] text-[#4B5A50]">{plural(next.count, 'valor por pagar', 'valores por pagar')}</span>
                        </span>
                    </span>
                </div>
            </Card>
        </Link>
    );
}

/**
 * «Pendiente de enero» (como la app, JanuaryCard): enero trae también la cuota de diciembre
 * adelantada, y el próximo pago solo mostraría lo que vence el 15. Aquí va todo lo de enero.
 */
export function JanuaryCard({ block, pagosHref }: { block: JanuaryBlock; pagosHref: string }) {
    return (
        <Link href={pagosHref} className="press block rounded-[26px]">
            <Card className="space-y-2">
                <Eyebrow>Pendiente de enero</Eyebrow>
                <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 text-[#13251A]"><BigMoney value={block.pending} className="text-[32px]" /></span>
                    <SomaMascot pose="calendar" size={62} />
                </div>
                <ul className="space-y-1">
                    {block.lines.map((line) => (
                        <li key={line.id} className="flex items-center gap-2 text-[15px]">
                            <Dot color={line.color} />
                            <span className="min-w-0 flex-1 text-[#4B5A50]">{line.label}</span>
                            <span className="font-semibold tabular-nums text-[#13251A]">{fmtMoney2(line.pending)}</span>
                        </li>
                    ))}
                </ul>
                <p className="flex items-center gap-1 text-[13px] font-bold text-[#1E4D2B]">Ver vencimientos en Pagos <ChevronRight className="h-4 w-4" aria-hidden="true" /></p>
            </Card>
        </Link>
    );
}

/** Sin atrasos ni próximo pago: «Estás al día». */
export function UpToDate({ pagosHref }: { pagosHref: string }) {
    return (
        <Link href={pagosHref} className="press block rounded-[26px]">
            <Card tone="soft" className="flex items-center gap-3">
                <SomaMascot pose="ok" size={56} fallback={<CheckCircle2 className="h-[26px] w-[26px] shrink-0 text-[#1E4D2B]" aria-hidden="true" />} />
                <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-[#13251A]">Estás al día</span>
                    <span className="block text-[15px] text-[#4B5A50]">Sin pagos pendientes</span>
                </span>
                <ChevronRight className="h-5 w-5 text-[#1E4D2B]" aria-hidden="true" />
            </Card>
        </Link>
    );
}

/** Anillo de progreso (capital devuelto), reutilizado en Inicio y Préstamo. */
export function ProgressRing({ pct, size = 64, stroke = 8, track = '#EFEDE6', color = '#C9A24A', children }: {
    pct: number; size?: number; stroke?: number; track?: string; color?: string; children?: React.ReactNode;
}) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const len = Math.max(0, Math.min(100, pct)) / 100 * c;
    return (
        <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="absolute inset-0 -rotate-90">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
                {len > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${len} ${c}`} className="ring-draw" style={{ ['--ring-len' as string]: `${len}` }} />}
            </svg>
            <span className="relative text-center">{children}</span>
        </span>
    );
}

/** Inicio: el préstamo activo con su barra; con varios, una línea que lleva a Préstamo. */
export function LoanBrief({ loans, href }: { loans: LoanView[]; href: string }) {
    const active = loans.filter((loan) => loan.installments.some((i) => i.status !== 'paid'));
    const loan = active[0];
    if (!loan) return null;
    if (active.length > 1) {
        return (
            <Link href={href} className="press block rounded-[26px]">
                <Card>
                    <span className="flex items-center gap-2">
                        <span className="flex-1 text-base font-semibold text-[#13251A]">{active.length} préstamos activos</span>
                        <ChevronRight className="h-5 w-5 text-[#1E4D2B]" aria-hidden="true" />
                    </span>
                    <span className="mt-1 block text-[15px] text-[#4B5A50]">Ver saldos y cuotas de cada préstamo</span>
                </Card>
            </Link>
        );
    }
    const s = summarizeLoan(loan);
    return (
        <Link href={href} className="press block rounded-[26px]">
            <Card className="space-y-2.5">
                <span className="flex items-center justify-between gap-2">
                    <Eyebrow>Tu préstamo</Eyebrow>
                    <span className="text-[13px] font-bold text-[#4B5A50]">{Math.round(loan.progress)}% devuelto</span>
                </span>
                <span className="block h-2 overflow-hidden rounded-full bg-[#E6ECF5]">
                    <span className="grow-in block h-full rounded-full bg-[#2F5FA8]" style={{ width: `${Math.max(0, Math.min(100, loan.progress))}%` }} />
                </span>
                <span className="flex justify-between gap-2 text-[15px]"><span className="text-[#4B5A50]">Capital por devolver</span><b className="font-display font-extrabold text-[#13251A]">{fmtMoney2(s.capitalLeft)}</b></span>
                {s.interestLeft > 0 && <span className="flex justify-between gap-2 text-[15px]"><span className="text-[#4B5A50]">Interés por pagar</span><b className="font-display font-extrabold text-[#13251A]">{fmtMoney2(s.interestLeft)}</b></span>}
            </Card>
        </Link>
    );
}
