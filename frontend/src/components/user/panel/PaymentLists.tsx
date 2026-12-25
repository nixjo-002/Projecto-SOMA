"use client";

import { useState } from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, ChevronDown } from 'lucide-react';
import { CONCEPTS, fmtMoney2, periodLabel } from '@/lib/memberFinance';
import { adminFeeCoverNote, dueComposition, longDay, monthName, shortDay, yearLegend, type DueLine, type DueSummary, type MonthCell, type MonthState, type PaidGroup } from '@/lib/memberPanel';
import { BigMoney, Card, ChargeRow, Eyebrow } from './ui';
import { SomaMascot } from '@/components/ui/SomaMascot';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** «diciembre 2026», como lo escribe la app bajo cada cargo. */
const periodName = (period: string) => `${monthName(Number(period.slice(5, 7)) - 1)} ${period.slice(0, 4)}`;

function dueDetail(line: DueLine, today: string) {
    if (line.daysOverdue > 0) return line.fine > 0 ? null : `Venció el ${shortDay(line.dueDay)} · sin multa`;
    return line.partial ? `Abono parcial · falta ${fmtMoney2(line.pendingBase)}` : `Vence el ${longDay(line.dueDay, today)}`;
}

/** Pagos → Por pagar: primero lo atrasado, luego cada fecha próxima; cada multa explicada. */
export function DueList({ due, today }: { due: DueSummary; today: string }) {
    if (due.groups.length === 0) {
        return (
            <Card tone="soft" className="text-center">
                <SomaMascot pose="ok" size={112} className="mx-auto" fallback={<CheckCircle2 className="mx-auto h-10 w-10 text-[#1E4D2B]" aria-hidden="true" />} />
                <p className="mt-2 font-display text-lg font-extrabold text-[#13251A]">No tienes nada por pagar</p>
                <p className="text-sm text-[#4B5A50]">Cuando se genere tu próxima cuota aparecerá aquí.</p>
            </Card>
        );
    }
    return (
        <div className="space-y-3">
            {due.groups.map((group) => (
                <Card key={group.key} className={`!pb-1.5 sm:!pb-3 ${group.overdue ? 'border-[1.5px] border-[#F2C4BC]' : ''}`}>
                    <section aria-label={group.overdue ? 'Atrasado' : `Vence el ${longDay(group.dueDay!, today)}`}>
                        <ListHeading overdue={group.overdue} title={group.overdue ? 'Atrasado' : `Vence el ${longDay(group.dueDay!, today)}`} total={group.total} />
                        <ul className="mt-1">
                            {group.lines.map((line) => (
                                <ChargeRow
                                    key={line.id}
                                    color={line.color}
                                    title={line.label}
                                    detail={periodName(line.charge.period)}
                                    extra={<>
                                        {dueDetail(line, today) && <p className="text-[13px] text-[#4B5A50]">{dueDetail(line, today)}</p>}
                                        {line.fine > 0 && <p className="text-[13px] font-bold text-[#C2412D]">+{fmtMoney2(line.fine)} de multa · {plural(line.daysOverdue, 'día', 'días')}</p>}
                                        {adminFeeCoverNote(line.charge) && <p className="text-[13px] font-semibold text-[#7A5B12]">{adminFeeCoverNote(line.charge)}</p>}
                                    </>}
                                    amount={fmtMoney2(line.amount)}
                                />
                            ))}
                        </ul>
                    </section>
                </Card>
            ))}
            {due.groups.length > 1 && (
                <div className="flex items-center justify-between rounded-[20px] bg-[#1E4D2B] px-4 py-3 text-[#F6F5F0]">
                    <span className="font-bold">Todo lo pendiente</span>
                    <span className="font-display text-lg font-extrabold">{fmtMoney2(due.total)}</span>
                </div>
            )}
        </div>
    );
}

/** El mes del cargo solo se nombra si no es el mismo mes en que se pagó. */
function paidDetail(partial: boolean, period: string, day: string | null): string | undefined {
    const parts: string[] = [];
    if (partial) parts.push('Abono parcial');
    if (!day || day.slice(0, 7) !== period) parts.push(`Cargo de ${monthName(Number(period.slice(5, 7)) - 1)}${period.slice(0, 4) !== (day ?? period).slice(0, 4) ? ` de ${period.slice(0, 4)}` : ''}`);
    return parts.length ? parts.join(' · ') : undefined;
}

/** Pagos → Pagados: lo que ya pagué, agrupado por el día en que quedó pagado. */
export function PaidList({ history, today }: { history: PaidGroup[]; today: string }) {
    if (history.length === 0) return (
        <Card className="text-center text-sm text-[#4B5A50]">
            <SomaMascot pose="notebook" size={112} className="mx-auto mb-1" />
            Todavía no hay pagos registrados.
        </Card>
    );
    return (
        <div className="space-y-3">
            {history.map((group) => (
                <Card key={group.key} className="!pb-1.5 sm:!pb-3">
                    <ListHeading paid title={group.day ? `Pagado el ${longDay(group.day, today)}` : `Abonos de ${periodLabel(group.period)}`} total={group.total} />
                    <ul className="mt-1">
                        {group.lines.map((line) => (
                            <ChargeRow
                                key={line.id}
                                color={line.color}
                                title={line.label}
                                detail={paidDetail(line.partial, line.period, group.day)}
                                extra={line.fine > 0 && <p className="text-[13px] text-[#4B5A50]">Más {fmtMoney2(line.fine)} de multa</p>}
                                amount={fmtMoney2(line.amount + line.fine)}
                            />
                        ))}
                    </ul>
                </Card>
            ))}
        </div>
    );
}

/** Encabezado de un grupo de la lista: ícono, fecha o «Atrasado» y su total. */
function ListHeading({ title, total, overdue = false, paid = false }: { title: string; total: number; overdue?: boolean; paid?: boolean }) {
    return (
        <div className="flex items-start justify-between gap-2.5">
            <span className="flex min-w-0 flex-1 items-center gap-2">
                {overdue ? <AlertCircle className="h-5 w-5 shrink-0 fill-[#C2412D] text-white" aria-hidden="true" />
                    : paid ? <CheckCircle2 className="h-5 w-5 shrink-0 fill-[#2E7D4F] text-white" aria-hidden="true" />
                        : <CalendarDays className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />}
                <span className="text-base font-extrabold text-[#13251A]">{title}</span>
            </span>
            <span className="shrink-0 font-display text-xl font-extrabold text-[#13251A]">{fmtMoney2(total)}</span>
        </div>
    );
}

/** Pagos, arriba: lo que toca pagar primero (lo atrasado o el próximo vencimiento) por concepto. */
export function PaymentDue({ due, today }: { due: DueSummary; today: string }) {
    const group = due.groups[0];
    if (!group) return null;
    const parts = dueComposition(group.lines);
    return (
        <Card className="space-y-2.5">
            <Eyebrow>{group.overdue ? 'Pagos atrasados' : group.dueDay === today ? 'Vence hoy' : `Vence el ${longDay(group.dueDay!, today)}`}</Eyebrow>
            <div className="flex items-center justify-between gap-3">
                <p className="text-[#13251A]"><BigMoney value={group.total} className="text-[36px]" /></p>
                {!group.overdue && group.dueDay && <SomaMascot pose="calendar" size={62} />}
            </div>
            {parts.map((p) => (
                <p key={p.key} className="flex items-center gap-2.5 text-[15px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
                    <span className="flex-1 text-[#4B5A50]">{p.label}</span>
                    <b className="font-semibold text-[#13251A]">{fmtMoney2(p.amount)}</b>
                </p>
            ))}
            <p className="text-[13px] text-[#4B5A50]">{group.overdue ? 'Incluye solo cargos vencidos y sus multas.' : 'Este importe corresponde a un solo vencimiento.'}</p>
        </Card>
    );
}

// Colores de los meses del año (estados, no conceptos): verde al día, rojo atrasado.
const STATE_COLOR: Record<MonthState, string> = {
    paid: '#2E7D4F',
    partial: '#C9A24A',
    overdue: '#C2412D',
    upcoming: '#D9D5C7',
    none: '#EFEDE6',
};

/** «Calendario de pagos · 2026», plegable como en la app: los 12 meses y, al tocar uno, qué tiene. */
export function YearCalendar({ months, year }: { months: MonthCell[]; year: number }) {
    const [expanded, setExpanded] = useState(false);
    const [selected, setSelected] = useState<number | null>(null);
    const counted = months.filter((m) => m.state !== 'none');
    const ok = counted.filter((m) => m.state === 'paid').length;
    const legend = yearLegend(months).filter((l) => l.state !== 'none');
    const detail = selected === null ? null : months[selected];
    return (
        <div>
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="press flex min-h-12 w-full items-center gap-3 px-1.5 text-left">
                <CalendarDays className="h-[22px] w-[22px] shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                <span className="flex-1 text-base font-semibold text-[#13251A]">Calendario de pagos · {year}</span>
                <ChevronDown className={`h-5 w-5 text-[#1E4D2B] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {expanded && (
                <Card className="animate-in fade-in mt-2 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="font-display text-[22px] font-extrabold text-[#13251A]">Tu año {year}</p>
                        <p className="text-[13px] font-bold text-[#4B5A50]">{ok} de {counted.length} meses al día</p>
                    </div>
                    <div className="grid grid-cols-6 gap-2">
                        {months.map((m) => (
                            <button
                                key={m.period}
                                type="button"
                                aria-pressed={selected === m.index}
                                aria-label={`${monthName(m.index)}: ${legend.find((l) => l.state === m.state)?.label ?? 'sin valores'}`}
                                onClick={() => setSelected(selected === m.index ? null : m.index)}
                                className={`press flex min-h-[52px] flex-col items-center justify-center gap-1.5 rounded-[14px] bg-[#F6F5F0] text-sm font-bold text-[#13251A] ${selected === m.index ? 'border-2 border-[#1E4D2B]' : 'border border-[#E4E1D6]'}`}
                            >
                                {monthName(m.index).slice(0, 3).replace(/^./, (c) => c.toUpperCase())}
                                <span className="h-1 w-[22px] rounded-full" style={{ background: STATE_COLOR[m.state] }} />
                            </button>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3.5 gap-y-1.5">
                        {legend.map((l) => (
                            <span key={l.state} className="flex items-center gap-1.5 text-[13px] text-[#4B5A50]">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATE_COLOR[l.state] }} />{l.label}
                            </span>
                        ))}
                    </div>
                    {detail ? (
                        <div className="space-y-2 rounded-2xl bg-[#F6F5F0] p-3">
                            <p className="text-base font-semibold text-[#13251A]">{monthName(detail.index).replace(/^./, (c) => c.toUpperCase())} {year}</p>
                            {detail.charges.length === 0 && <p className="text-[15px] text-[#4B5A50]">Este mes no tiene valores.</p>}
                            {detail.charges.map((c) => (
                                <p key={c.id} className="flex items-center gap-2.5 text-[15px]">
                                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CONCEPTS[c.conceptKey].color }} aria-hidden="true" />
                                    <span className="min-w-0 flex-1 text-[#4B5A50]">{c.shownLabel ?? CONCEPTS[c.conceptKey].label}</span>
                                    {c.liveStatus === 'paid'
                                        ? <span className="flex shrink-0 items-center gap-1 font-semibold text-[#13251A]">{fmtMoney2(c.paidNum)}<CheckCircle2 className="h-[18px] w-[18px] text-[#2E7D4F]" aria-label="pagado" /></span>
                                        : <span className="shrink-0 font-semibold text-[#B42318]">Falta {fmtMoney2(c.totalPending)}</span>}
                                </p>
                            ))}
                        </div>
                    ) : <p className="text-[13px] text-[#4B5A50]">Toca un mes para ver qué tiene.</p>}
                </Card>
            )}
        </div>
    );
}
