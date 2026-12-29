'use client';

import { OwnerPicker, hasOwner, type Owner } from '../liquidity/OwnerPicker';
import { CashStep } from '@/components/ui/CashStep';
import { mobileDollars } from '@/lib/mobileDollars';
import { useMobileAdminShell } from '@/components/admin/MobileAdminShell';
import { useMemo, useState } from 'react';
import { ChevronDown, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Briefcase, Gift, HandCoins, Landmark, Minus, Plus, Search, Undo2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { BalanceChart } from '@/components/admin/personal/BalanceChart';
import { paymentShare, matchesCashFilter, filteredNet, CASH_FILTERS, cashDays, cashMonthBreakdown, cashMonthSeries, type CashEntry, type CashFilter, type CashStatementData } from '@/lib/cashStatement';

// Estado de cuenta de la caja del grupo, como la app del banco: lo que pagan los socios, lo que
// sale para préstamos y los movimientos no oficiales, cada uno con el saldo que dejó. El saldo al
// cerrar el mes es el mismo "Capital disponible" de la tarjeta de arriba (mismo cálculo).

const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const webDollars = (n: number) => (n < 0 ? `−${money.format(-n)}` : money.format(n));
const PREVIEW_ROWS = 12;
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const dayLabel = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
const ecuadorToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const KIND_STYLE: Record<CashEntry['kind'], { icon: typeof Wallet; box: string }> = {
    sale: { icon: Plus, box: 'bg-emerald-50 text-emerald-700' },
    investment: { icon: ArrowUpRight, box: 'bg-rose-50 text-rose-700' },
    withdrawal: { icon: ArrowUpRight, box: 'bg-rose-50 text-rose-700' },
    payment: { icon: ArrowDownLeft, box: 'bg-emerald-50 text-emerald-700' },
    loan: { icon: HandCoins, box: 'bg-sky-50 text-sky-700' },
    movement_in: { icon: Plus, box: 'bg-teal-50 text-teal-700' },
    movement_out: { icon: ArrowUpRight, box: 'bg-rose-50 text-rose-700' },
    movement_recovery: { icon: Undo2, box: 'bg-emerald-50 text-emerald-700' },
    closeout_payout: { icon: Gift, box: 'bg-amber-50 text-amber-800' },
    closeout_reversal: { icon: Undo2, box: 'bg-amber-50 text-amber-800' },
    admin_fee_payout: { icon: Briefcase, box: 'bg-cyan-50 text-cyan-800' },
    admin_fee_reversal: { icon: Undo2, box: 'bg-cyan-50 text-cyan-800' },
    soma_fines: { icon: Landmark, box: 'bg-[#1E4D2B]/10 text-[#1E4D2B]' },
};

function MovementDialog({ type, groupId, month, onClose, onSaved }: { type: 'in' | 'out'; groupId: string; month: string; onClose: () => void; onSaved: () => void }) {
    const today = ecuadorToday();
    const lastDay = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10);
    const [owner, selectOwner] = useState<Owner>({});
    const [recoverable, setRecoverable] = useState(false);
    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [date, setDate] = useState(today.startsWith(month) ? today : lastDay < today ? lastDay : `${month}-01`);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const inflow = type === 'in';

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (saving) return;
        if (!inflow && (recoverable || owner.externalName !== undefined) && !hasOwner(owner)) {
            setError('Elige una persona o escribe su nombre.');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const res = await fetch(`/api/admin/groups/${groupId}/liquidity/movements`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // Mediodía de Ecuador: el día elegido no cambia al guardarse en hora UTC.
                body: JSON.stringify({ ...owner, type, recoverable: !inflow && recoverable, amount: Number(amount), description: description.trim(), period: date.slice(0, 7), date: `${date}T17:00:00.000Z` }),
            });
            if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'No se pudo registrar.');
            toast.success(inflow ? 'Ingreso registrado.' : 'Salida registrada.');
            onSaved();
            onClose();
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'No se pudo registrar.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div data-cash-screen className="soma-sheet fixed inset-0 z-50 flex items-center justify-center p-4">
          <CashStep onBack={onClose} busy={saving} />
            <div className="absolute inset-0 bg-slate-950/60" onClick={() => !saving && onClose()} />
            <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={inflow ? 'Registrar ingreso a la caja' : 'Registrar salida de la caja'} className="relative max-h-[90dvh] overflow-y-auto w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
                <div>
                    <h3 className="font-display text-lg font-semibold text-[#13251A]">{inflow ? 'Ingreso a la caja' : 'Salida de la caja'}</h3>
                    <p className="mt-0.5 text-sm text-slate-500">{inflow ? 'Dinero que entra fuera de las cuotas y pagos (una rifa, una donación…).' : 'Registra un gasto o dinero que deben devolver al grupo.'}</p>
                </div>
                <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600">Concepto</span>
                    <input required maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={inflow ? 'Ej.: Rifa del grupo' : 'Ej.: Materiales'} className="w-full rounded-xl px-3.5 py-2.5 text-base ring-1 ring-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:text-sm" />
                </label>
                {!inflow && <label className="flex min-h-12 items-center gap-3 rounded-xl bg-[#EFF4EE] p-3 text-sm">
                    <input className="size-5 shrink-0 accent-[#19472D]" type="checkbox" checked={recoverable} onChange={e => setRecoverable(e.target.checked)} />
                    <span><strong className="block">Me lo van a devolver</strong>{recoverable ? 'Aparecerá en «Por devolver».' : 'Se registrará como gasto definitivo.'}</span>
                </label>}
                {!inflow && <OwnerPicker groupId={groupId} value={owner} required={recoverable}
                    onChange={next => { selectOwner(next); setError(''); }} />}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">Monto (USD)</span>
                        <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" className="w-full rounded-xl px-3.5 py-2.5 text-base ring-1 ring-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:text-sm" />
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">Fecha</span>
                        <input required type="date" min={`${month}-01`} max={lastDay} value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl px-3.5 py-2.5 text-base ring-1 ring-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:text-sm" />
                    </label>
                </div>
                {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" data-cash-exit onClick={onClose} disabled={saving} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
                    <button type="submit" disabled={saving} className={`min-h-11 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-60 ${inflow ? 'bg-[#1E4D2B] hover:bg-[#245A33]' : 'bg-rose-700 hover:bg-rose-800'}`}>{saving ? 'Guardando…' : inflow ? 'Registrar ingreso' : 'Registrar salida'}</button>
                </div>
            </form>
        </div>
    );
}

export default function CashStatement({ groupId, monthIndex, year, data, onNavigate, onChanged }: {
    groupId: string;
    monthIndex: number;
    year: number;
    data: CashStatementData | null;
    onNavigate?: (dir: 'prev' | 'next') => void;
    onChanged: () => void;
}) {
    const fmt = useMobileAdminShell() ? mobileDollars : webDollars;
    const [filter, setFilter] = useState<CashFilter>('all');
    const [search, setSearch] = useState('');
    const [dialog, setDialog] = useState<'in' | 'out' | null>(null);
    const [expandedPeriod, setExpandedPeriod] = useState<string | null>(null);
    const month = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

    const expanded = expandedPeriod === month;
    const monthData = data?.months.find((m) => m.month === month) ?? null;
    const days = useMemo(() => (data ? cashDays(data.entries, month, filter, search) : []), [data, month, filter, search]);
    const series = useMemo(() => (data && monthData ? cashMonthSeries(data.entries, monthData) : []), [data, monthData]);
    const breakdown = useMemo(() => (data ? cashMonthBreakdown(data.entries, month) : null), [data, month]);
    const today = ecuadorToday();
    const currentMonth = today.startsWith(month);
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).toISOString().slice(0, 10);
    const hasEntries = !!data?.entries.some(e => e.month === month);
    const count = days.reduce((sum, d) => sum + d.rows.length, 0);
    // Un mes con muchos pagos alargaría todo el Resumen: se muestran los primeros y el resto a pedido.
    const visibleDays = useMemo(() => {
        if (expanded) return days;
        let left = PREVIEW_ROWS;
        const out: typeof days = [];
        for (const d of days) {
            if (left <= 0) break;
            out.push({ ...d, rows: d.rows.slice(0, left) });
            left -= d.rows.length;
        }
        return out;
    }, [days, expanded]);

    return (
        <section aria-label="Estado de cuenta de la caja" className="min-w-0 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className="bg-[#1E4D2B] px-5 pb-4 pt-5 text-[#F6F5F0] sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {onNavigate && <div className="w-full min-w-0 sm:w-auto">
                        <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#F4D99B]">Mes completo</p>
                        <div className="mt-1 flex items-center justify-between gap-1">
                            <button type="button" aria-label="Mes anterior" onClick={() => onNavigate('prev')} disabled={monthIndex === 0} className="flex h-11 w-11 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 disabled:opacity-30"><ArrowLeft className="h-4 w-4" /></button>
                            <h3 className="font-display text-base font-semibold tracking-tight sm:text-xl">{MONTHS[monthIndex]} {year}</h3>
                            <button type="button" aria-label="Mes siguiente" onClick={() => onNavigate('next')} disabled={monthIndex === 11} className="flex h-11 w-11 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 disabled:opacity-30"><ArrowRight className="h-4 w-4" /></button>
                        </div>
                    </div>}
                    <div className="flex w-full gap-2 sm:w-auto [&>button]:flex-1 [&>button]:justify-center">
                        <button type="button" onClick={() => setDialog('in')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#C9A24A] px-4 text-sm font-bold text-[#13251A] hover:bg-[#D6B25C]"><Plus className="h-4 w-4" /> Ingreso</button>
                        <button type="button" onClick={() => setDialog('out')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/15"><Minus className="h-4 w-4" /> Salida</button>
                    </div>
                </div>

                {monthData && (
                    <>
                        {!hasEntries && monthData.opening === monthData.closing ?
                            <p className="mt-4 flex flex-wrap items-center justify-between gap-1 text-sm">Saldo sin cambios <strong className="text-lg tabular-nums">{fmt(monthData.opening)}</strong></p> :
                        <dl className="mt-4 flex flex-wrap justify-between gap-3">
                            <div>
                                <dt className="text-xs text-white/65">Saldo al empezar</dt>
                                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{fmt(monthData.opening)}</dd>
                            </div>
                            <div className="text-right">
                                <dt className="text-xs text-white/65">{currentMonth ? 'Saldo al cierre' : 'Saldo al cerrar'}</dt>
                                <dd className="mt-0.5 font-display text-xl font-semibold tabular-nums text-white">{fmt(monthData.closing)}</dd>
                            </div>
                        </dl>}
                        {hasEntries && series.length > 1 && (
                            <div className="mt-3">
                                <BalanceChart points={series} until={currentMonth ? today : lastDay} height={130} theme="dark"
                                    ariaLabel={`Saldo de la caja en ${MONTHS[monthIndex]}: empezó en ${fmt(monthData.opening)} y ${currentMonth ? 'hoy es' : 'cerró en'} ${fmt(monthData.closing)}.`} />
                            </div>
                        )}
                        {hasEntries && breakdown && (
                            <ul className="mt-3 flex flex-col gap-y-1.5 text-sm sm:flex-row sm:flex-wrap sm:gap-x-6 [&_li]:flex-wrap [&_strong]:whitespace-nowrap">
                                <li className="flex items-center justify-between gap-2 sm:justify-start"><span className="text-white/70">Pagos de socios</span><strong className="tabular-nums text-[#9FD3AE]">+{fmt(breakdown.members)}</strong></li>
                                {([['Ventas', breakdown.sales], ['Inversiones', -breakdown.investments], ['Retiros', -breakdown.withdrawals]] as const).filter(([, value]) => value !== 0).map(([name, value]) => (
                                    <li className="flex justify-between gap-2" key={name}><span>{name}</span><strong>{fmt(value)}</strong></li>
                                ))}
                                {breakdown.loans > 0 && <li className="flex items-center justify-between gap-2 sm:justify-start"><span className="text-white/70">Desembolsos</span><strong className="tabular-nums text-[#F4B4BE]">−{fmt(breakdown.loans)}</strong></li>}
                                {(breakdown.unofficialIn > 0 || breakdown.unofficialOut > 0) && (
                                    <li className="col-span-2 flex items-center justify-between gap-2 sm:justify-start"><span className="text-white/70">Otros movimientos</span><strong className="tabular-nums">{[breakdown.unofficialIn > 0 && `+${fmt(breakdown.unofficialIn)}`, breakdown.unofficialOut > 0 && `−${fmt(breakdown.unofficialOut)}`].filter(Boolean).join(' / ')}</strong></li>
                                )}
                                {breakdown.adminFee !== 0 && (
                                    <li className="col-span-2 flex items-center justify-between gap-2 sm:justify-start"><span className="text-white/70">Gestión a la administración</span><strong className="tabular-nums text-[#F4B4BE]">{fmt(-breakdown.adminFee)}</strong></li>
                                )}
                                {breakdown.somaFines !== 0 && (
                                    <li className="col-span-2 flex items-center justify-between gap-2 sm:justify-start"><span className="text-white/70">Multas al Fondo SOMA</span><strong className="tabular-nums text-[#F4B4BE]">−{fmt(breakdown.somaFines)}</strong></li>
                                )}
                                {breakdown.closeout !== 0 && (
                                    <li className="col-span-2 flex items-center justify-between gap-2 sm:justify-start"><span className="text-white/70">Entregas del cierre</span><strong className="tabular-nums text-[#F4B4BE]">{fmt(-breakdown.closeout)}</strong></li>
                                )}
                            </ul>
                        )}
                    </>
                )}
            </div>

            {hasEntries && <div className="space-y-3 border-b border-slate-100 px-5 py-3 sm:flex sm:items-center sm:gap-3 sm:space-y-0 sm:px-6">
                <div className="relative min-w-0 flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Buscar en el estado de cuenta" placeholder="Buscar socio o concepto" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-xl py-2.5 pl-10 pr-3.5 text-base ring-1 ring-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:text-sm" />
                </div>
                <div role="group" aria-label="Tipo de movimiento" className="flex flex-wrap gap-1.5">
                    {CASH_FILTERS.filter(option => option.value === 'all' || option.value === filter ||
                        data?.entries.some(e => e.month === month && matchesCashFilter(e, option.value))).map((option) => (
                        <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}
                            className={`min-h-11 rounded-full px-3 text-sm font-semibold transition sm:min-h-9 ${filter === option.value ? 'bg-[#1E4D2B] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>}

            {hasEntries && (filter !== 'all' || !!search.trim()) && <p role="status" className="flex flex-wrap justify-between gap-2 bg-[#EFF4EE] px-5 py-3 text-sm text-[#19472D]">
                <span>{count} {count === 1 ? 'resultado' : 'resultados'}</span>
                <strong>Neto en caja {fmt(filteredNet(days, filter))}</strong>
            </p>}
            {!data ? (
                <div className="animate-pulse space-y-3 p-6" aria-label="Cargando el estado de cuenta">{[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-xl bg-slate-100" />)}</div>
            ) : days.length ? (
                <>
                    {visibleDays.map((d) => (
                        <div key={d.day}>
                            <p className="bg-[#F6F5F0] px-5 py-2 text-xs font-semibold capitalize text-[#13251A]/70 sm:px-6">{dayLabel(d.day)}</p>
                            <ul className="divide-y divide-slate-100">
                                {d.rows.map((entry) => {
                                    return (
                                        <li key={entry.id} className="px-5 py-3.5 sm:px-6">
                                            <StatementRow entry={entry} fmt={fmt} filter={filter} />
                                            {/* La multa de este pago, pegada debajo: sale de la caja al Fondo SOMA. */}
                                            {entry.attached.map((fine) => (
                                                <details key={fine.id} className="ml-[18px] mt-2">
                                                <summary className="flex cursor-pointer min-w-0 items-center gap-3 border-l-2 border-[#C9A24A]/60 py-1 pl-[26px]">
                                                    <Landmark aria-hidden className="h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-xs font-semibold text-[#1E4D2B]">{fine.title}</p>
                                                        {fine.detail && <p className="text-xs text-slate-500">{fine.detail}</p>}
                                                    </div>
                                                    <div className="shrink-0 text-right">
                                                        <p className="text-xs font-semibold tabular-nums text-rose-700">−{fmt(Math.abs(fine.amount))}</p>
                                                        <p className="text-xs tabular-nums text-slate-500">Saldo {fmt(fine.balanceAfter)}</p>
                                                    </div>
                                                </summary>
                                                <p className="py-2 pl-7 text-xs leading-5 text-slate-600">
                                                    Del pago de {fmt(entry.amount)}, {fmt(Math.abs(fine.amount))} pasaron al Fondo SOMA por multa.
                                                    El socio ya cubrió ese importe.
                                                </p>
                                                </details>
                                            ))}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                    {!expanded && count > PREVIEW_ROWS && (
                        <button type="button" onClick={() => setExpandedPeriod(month)} className="min-h-11 w-full border-t border-slate-100 text-sm font-semibold text-[#1E4D2B] hover:bg-[#F6F5F0]">
                            Ver los {count} movimientos
                        </button>
                    )}
                    <p className="px-5 py-3 text-center text-xs text-slate-500 sm:px-6">
                        {count} {count === 1 ? 'movimiento' : 'movimientos'}
                    </p>
                </>
            ) : (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Wallet className="h-6 w-6" /></span>
                    <p className="font-semibold text-slate-700">Sin movimientos</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">{hasEntries ? 'Ningún movimiento coincide con el filtro.' : 'En este mes no entró ni salió dinero de la caja.'}</p>
                </div>
            )}

            {dialog && <MovementDialog type={dialog} groupId={groupId} month={month} onClose={() => setDialog(null)} onSaved={onChanged} />}
        </section>
    );
}

export function StatementRow({ entry, fmt, filter = 'all' }: { entry: CashEntry; filter?: CashFilter; fmt: (n: number) => string }) {
  const [open, setOpen] = useState(false);
  const lines = entry.kind === 'payment' ? entry.breakdown : undefined;
  const { icon: Icon, box } = KIND_STYLE[entry.kind];
  const inflow = entry.amount >= 0;
  const share = paymentShare(entry, filter);
  const content = (
    <>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${box}`}><Icon className="size-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-slate-900">{entry.title}</span>
        {share !== null && <span className="block text-xs text-slate-600">Del pago de {fmt(entry.amount)}</span>}
        {share === null && entry.detail && !(lines?.length && open) && <span className="mt-0.5 line-clamp-2 text-xs text-slate-500">{entry.detail}</span>}
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className={`flex items-center justify-end gap-1 text-sm font-semibold ${inflow ? 'text-emerald-700' : 'text-rose-700'}`}>
          {inflow ? '+' : '−'}{fmt(Math.abs(share ?? entry.amount))}
          {!!lines?.length && <ChevronDown aria-hidden className={`size-4 ${open ? 'rotate-180' : ''}`} />}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">Saldo {fmt(entry.balanceAfter)}</span>
      </span>
    </>
  );
  if (!lines?.length) return <div className="flex min-w-0 items-center gap-3">{content}</div>;
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left focus-visible:outline-emerald-700">
        {content}
      </button>
      {open && <ul className="mt-2 border-l-2 border-emerald-100 pl-3 text-sm text-slate-700 sm:ml-4">
        {lines.map(({ member, period, label, amount, partial }, index) => {
          const previous = lines[index - 1];
          const month = period && /^\d{4}-(0[1-9]|1[0-2])$/.test(period)
            ? MONTHS[Number(period.slice(5)) - 1] + ' ' + period.slice(0, 4) : period;
          return (
            <li key={index}>
              {member && member !== previous?.member && <p className="break-words pt-2 font-semibold">{member}</p>}
              {month && (period !== previous?.period || member !== previous?.member) &&
                <p className="pb-1 pt-2 text-xs font-semibold text-slate-500">{month}</p>}
              <div className={`flex justify-between gap-3 py-1 ${label === 'Multa' ? 'text-amber-800' : ''}`}>
                <span className="min-w-0 break-words">{label}{partial && <span className="text-xs"> · Abono</span>}</span>
                <strong className="shrink-0 font-medium tabular-nums">{fmt(amount)}</strong>
              </div>
            </li>
          );
        })}
      </ul>}
    </>
  );
}
