import { useMobileAdminShell } from '@/components/admin/MobileAdminShell';
import React, { useState, useEffect } from 'react';
import { Wallet, TrendingUp, Landmark, DollarSign, Gift, Briefcase, Percent, AlertTriangle, Banknote, ArrowLeft, ArrowRight, Calendar, Target, CheckCircle2, Plus, type LucideIcon } from 'lucide-react';
import { mobileDollars } from '@/lib/mobileDollars';
import type { CashStatementData } from '@/lib/cashStatement';
import { lazyComponent } from '@/components/ui/lazyComponent';
import { ChargeCoverage, type CoverageRow } from './ChargeCoverage';
import CashStatement from './cash-statement/CashStatement';
const pending = <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-white">Abriendo detalle…</div>;
const LiquidityDetailModal = lazyComponent(() => import('./LiquidityDetailModal'), pending);
const InterestAdjustmentsModal = lazyComponent(() => import('./InterestAdjustmentsModal'), pending);

interface GeneralSummaryTabProps {
    groupId?: string;
    annualAction?: React.ReactNode;
    cycleYear?: number;
    groupConfig?: Record<string, { enabled?: boolean }>;
}

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// Sinónimos con los que puede venir cada `type` de charge desde el backend (histórico de datos
// con distintas convenciones de nombres). Única fuente para todos los agregadores del panel.
const CHARGE_TYPE_ALIASES = {
    cuota: ['fee', 'Cuota'],
    agasajo: ['agasajo', 'Agasajo'],
    adminFee: ['adminFee', 'admin_fee'],
    loanCapital: ['loan_capital'],
    loanInterest: ['loan_interest'],
    // Multa congelada al omitir una cuota vencida en el Panel de Suspensión (ver
    // ChargesService.deletePendingFeesForMember) -- cargo propio, no confundir con
    // total_fines (la multa que ya venía embebida en el pago de otro cargo).
    fine: ['fine'],
} as const;
const KNOWN_CHARGE_TYPES = new Set<string>(Object.values(CHARGE_TYPE_ALIASES).flat());

interface MonthlyMetrics {
    chargeCoverage?: CoverageRow[];
    projected: { type: string; total_projected: string }[];
    collected: { type: string; total_collected: string; total_fines: string }[];
    settled: { type: string; total_settled: string; total_fines: string }[];
    cashReconciliation: { voucherCount: number; voucherTotal: number; assignedTotal: number; mismatchedCount: number };
    global: {
        availableLiquidity: number;
        totalCollectedAllTime: number;
        totalDisbursedAllTime: number;
        monthlyDisbursed: number;
        remainingBalance: number;
        monthlyLiquidityNet: number;
        closeoutPayoutsMonthly?: number;
        // Gestión entregada a la administración en el mes (docs/pago-de-gestion.md).
        adminFeePayoutsMonthly?: number;
        // Multas cobradas en el mes que pasan al Fondo SOMA (docs/multas-al-fondo-soma.md).
        somaFinesMonthly?: number;
    };
    yearlyBreakdown: { type: string; total: string; total_fines: string }[];
    yearlySettled: { type: string; total_settled: string; total_fines: string }[];
    yearlyBilled: { type: string; total_billed: string }[];
    interestSimulation?: { monthly: { collected: number; planned: number }; yearly: { collected: number; planned: number } };
}

const webDollars = (n: number) => '$' + n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CompactMetric = ({ icon: Icon, label, proj, coll, cash, settled, color, paidOff, paidOffAmount, onClick, simulation, showBreakdown = true }: {
    icon: LucideIcon; label: string; proj: number; coll: number; cash: number; settled: number;
    color: { bg: string; text: string; bar: string };
    paidOff?: boolean; paidOffAmount?: number; onClick?: () => void; simulation?: boolean; showBreakdown?: boolean;
}) => {
    const fmt = webDollars;
    if (useMobileAdminShell()) return <ReportLine icon={Icon} label={label} amount={paidOff ? paidOffAmount ?? coll : coll}
        expected={proj} settled={settled} adjust={onClick} simulated={simulation} paidOff={paidOff} />;
    const pct = proj > 0 ? (coll / proj) * 100 : 0;
    const bounded = Math.min(pct, 100);
    if (paidOff) {
        return (
            <div onClick={onClick} className={`bg-emerald-50/60 rounded-2xl border border-emerald-100 p-4 ${onClick ? 'cursor-pointer transition hover:shadow-md' : ''}`}>
                <div className="flex items-center gap-2.5 mb-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color.bg}`}>
                        <Icon className={`w-4 h-4 ${color.text}`} />
                    </div>
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 leading-tight">{label}</span>
                </div>
                <div className="flex items-center gap-1.5 mb-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-sm font-black text-emerald-700 tracking-tight">Pagado a totalidad</span>
                </div>
                <p className="text-[10px] font-semibold text-slate-400">Fondo completado: {fmt(paidOffAmount ?? coll)}</p>
                {settled > 0.009 && <p className="mt-1 text-[10px] text-slate-600">Comprobantes {fmt(cash)} · Liquidaciones {fmt(settled)}</p>}
            </div>
        );
    }
    return (
        <div onClick={onClick} className={`bg-white rounded-2xl border border-slate-100 p-4 transition-all hover:shadow-md ${onClick ? 'cursor-pointer' : ''}`}>
            <div className="flex items-center gap-2.5 mb-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color.bg}`}>
                    <Icon className={`w-4 h-4 ${color.text}`} />
                </div>
                <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 leading-tight">{label}</span>
            </div>
            <div className="flex items-baseline justify-between mb-2">
                <span className="text-xl font-black text-slate-800 tracking-tight">{fmt(coll)}</span>
                <span className={`text-[10px] font-bold ${pct >= 100 ? 'text-emerald-600' : 'text-amber-600'}`}>{pct.toFixed(0)}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-1.5">
                <div className={`h-full rounded-full transition-all duration-1000 ${pct >= 100 ? 'bg-emerald-500' : color.bar}`} style={{ width: `${Math.max(bounded, 2)}%` }} />
            </div>
            <p className="text-[10px] font-semibold text-slate-400">Previsto este mes: {fmt(proj)}</p>
            {simulation && <p className="mt-1 text-[10px] font-semibold text-amber-700">Simulación · no modifica la caja</p>}
            {showBreakdown && settled > 0.009 && <p className="mt-1 text-[10px] font-semibold text-slate-600">Comprobantes {fmt(cash)} · Liquidaciones {fmt(settled)}</p>}
        </div>
    );
};

const YearlyCard = ({ icon: Icon, label, collected, expected, cash, settled, color, onClick, simulation, showBreakdown = true }: {
    icon: LucideIcon; label: string; collected: number; expected: number; cash: number; settled: number; color: string; onClick?: () => void; simulation?: boolean; showBreakdown?: boolean;
}) => {
    const fmt = webDollars;
    if (useMobileAdminShell()) return <ReportLine icon={Icon} label={label} amount={collected} expected={expected}
        settled={settled} adjust={onClick} simulated={simulation} />;
    const pct = expected > 0 ? Math.min((collected / expected) * 100, 100) : 0;
    return (
        <div onClick={onClick} className={`rounded-xl border border-slate-100 bg-slate-50/50 p-3 ${onClick ? 'cursor-pointer transition hover:shadow-md' : ''}`}>
            <div className="flex items-center gap-2 mb-2">
                <Icon className={`w-3.5 h-3.5 ${color}`} />
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className={`text-lg font-black tracking-tight ${color}`}>{fmt(collected)}</span>
                <span className="text-xs font-bold text-slate-300">/</span>
                <span className="text-xs font-bold text-slate-400">{fmt(expected)}</span>
            </div>
            <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden mt-2">
                <div className={`h-full rounded-full transition-all duration-1000 ${pct >= 100 ? 'bg-emerald-500' : 'bg-indigo-400'}`} style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
            {simulation && <p className="mt-2 text-[10px] font-semibold text-amber-700">Simulación · no modifica la caja</p>}
            {showBreakdown && settled > 0.009 && <p className="mt-2 text-[10px] text-slate-600">Comprobantes {fmt(cash)} · Liquidaciones {fmt(settled)}</p>}
        </div>
    );
};

function ReportLine({ icon: Icon, label, amount, expected, settled, adjust, simulated, paidOff }: {
    icon: LucideIcon; label: string; amount: number; expected: number; settled: number;
    adjust?: () => void; simulated?: boolean; paidOff?: boolean;
}) {
    return (
        <div className="flex items-start gap-3 border-t border-[#EBEDE8] py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#E7F2E9] text-[#1E4D2B]"><Icon size={18} aria-hidden /></span>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-bold text-[#13251A]">
                    <span>{label}</span><span className="break-words text-base tabular-nums">{mobileDollars(amount)}</span>
                </div>
                <p className="text-sm text-[#536358]">{paidOff ? 'Fondo completo' : `Previsto ${mobileDollars(expected)}`}</p>
                {settled > 0 && <p className="text-xs text-[#536358]">Con ahorro previo {mobileDollars(settled)}</p>}
                {simulated && <p className="text-xs text-amber-800">Simulación sin efecto en caja</p>}
                {adjust && <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-bold text-[#1E4D2B]" onClick={adjust}>Simular ajustes <ArrowRight size={15} /></button>}
            </div>
        </div>
    );
}

export default function GeneralSummaryTab(props: GeneralSummaryTabProps) {
    return <GroupSummary key={`${props.groupId}:${props.cycleYear}`} {...props} />;
}

function CollectionDetail({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
    if (!collapsed) return <>{children}</>;
    return <details className="rounded-2xl bg-white">
        <summary className="cursor-pointer p-4 font-bold text-[#19472D]">Cobros por fecha y liquidaciones</summary>
        <p className="px-4 pb-2 text-sm text-slate-600">Aquí cada cobro aparece cuando se recibió. Los anticipos de otro período ya están incluidos arriba en los cargos que cubrieron.</p>
        {children}
    </details>;
}

function GroupSummary({ groupId, cycleYear, groupConfig, annualAction }: GeneralSummaryTabProps) {
    const embedded = useMobileAdminShell();
    const year = cycleYear ?? new Date().getFullYear();
    const [selectedDate, setSelectedDate] = useState(() => new Date(year, year === new Date().getFullYear() ? new Date().getMonth() : year < new Date().getFullYear() ? 11 : 0, 1));
    const [section, setSection] = useState<'month' | 'entries' | 'year'>('month');
    const [monthly, setMonthly] = useState<{ key: string; data: MonthlyMetrics | null }>();
    const [ledger, setLedger] = useState<{ key: string; data: CashStatementData | null }>();
    const [showLiquidityModal, setShowLiquidityModal] = useState(false);
    const [showInterestAdjustments, setShowInterestAdjustments] = useState(false);
    const [metricsRefreshKey, setMetricsRefreshKey] = useState(0);

    const navigateMonth = (dir: 'prev' | 'next') => {
        setSelectedDate(prev => {
            const d = new Date(prev);
            d.setMonth(Math.max(0, Math.min(11, d.getMonth() + (dir === 'prev' ? -1 : 1))));
            return d;
        });
    };

    const selectedYear = selectedDate.getFullYear();
    const selectedMonthIndex = selectedDate.getMonth();
    const monthString = `${selectedYear}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;
    const monthLabel = `${MONTH_NAMES[selectedMonthIndex]} De ${selectedYear}`;

    const showMetrics = !embedded || section !== 'entries';
    const ledgerKey = `${groupId}:${selectedYear}:${metricsRefreshKey}`;
    const metricsKey = `${ledgerKey}:${monthString}`;
    const statement = ledger?.key === ledgerKey ? ledger.data : null;
    const current = statement?.months.find(item => item.month === monthString);
    const metrics = monthly?.key === metricsKey ? monthly.data : null;
    const isLoading = monthly?.key !== metricsKey;
    const ledgerFailed = ledger?.key === ledgerKey && !current;
    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'visible') setMetricsRefreshKey(key => key + 1);
        };
        document.addEventListener('visibilitychange', refresh);
        return () => document.removeEventListener('visibilitychange', refresh);
    }, []);
    const retry = () => setMetricsRefreshKey(key => key + 1);

    // El estado de cuenta ya suma los doce meses en centavos. Se comparte con
    // Movimientos y permanece válido al cambiar de mes dentro del mismo ciclo.
    useEffect(() => {
        if (!groupId) return;
        const controller = new AbortController();
        const { signal } = controller;
        fetch(`/api/admin/charges/group/${groupId}/cash-statement/${selectedYear}`, { cache: 'no-store', signal })
            .then(async res => {
                if (!res.ok) throw new Error();
                const data: CashStatementData = await res.json();
                if (!Array.isArray(data?.entries) || !Array.isArray(data.months) ||
                    data.year !== selectedYear || data.months.some(m => ![m.opening, m.closing, m.income, m.outflow].every(Number.isFinite))) throw new Error();
                if (!signal.aborted) setLedger({ key: ledgerKey, data });
            })
            .catch(() => { if (!signal.aborted) setLedger({ key: ledgerKey, data: null }); });
        return () => controller.abort();
    }, [groupId, selectedYear, ledgerKey]);

    const needsMetrics = showMetrics && monthly?.key !== metricsKey;
    useEffect(() => {
        if (!groupId || !needsMetrics) return;
        const controller = new AbortController();
        const { signal } = controller;
        fetch(`/api/admin/charges/group/${groupId}/metrics/${monthString}`, { cache: 'no-store', signal })
            .then(async res => {
                if (!res.ok) throw new Error();
                const data: MonthlyMetrics = await res.json();
                if (!data?.global || !Array.isArray(data.projected) || !Array.isArray(data.collected) ||
                    !Array.isArray(data.yearlyBreakdown) || !Array.isArray(data.yearlyBilled)) throw new Error();
                if (!signal.aborted) setMonthly({ key: metricsKey, data });
            })
            .catch(() => { if (!signal.aborted) setMonthly({ key: metricsKey, data: null }); });
        return () => controller.abort();
    }, [groupId, monthString, metricsKey, needsMetrics]);

    // The adjustment modal can be opened from this section or from the sibling
    // distribution report. Refresh either way, without involving liquidity.
    useEffect(() => {
        const handleInterestSimulationChange = (event: Event) => {
            if ((event as CustomEvent<{ groupId: string }>).detail?.groupId === groupId) {
                setMetricsRefreshKey(key => key + 1);
            }
        };
        window.addEventListener('interest-simulation-adjustments-changed', handleInterestSimulationChange);
        window.addEventListener('annual-closeout-payouts-changed', handleInterestSimulationChange);
        window.addEventListener('admin-fee-payouts-changed', handleInterestSimulationChange);
        return () => {
            window.removeEventListener('interest-simulation-adjustments-changed', handleInterestSimulationChange);
            window.removeEventListener('annual-closeout-payouts-changed', handleInterestSimulationChange);
            window.removeEventListener('admin-fee-payouts-changed', handleInterestSimulationChange);
        };
    }, [groupId]);

    const carryoverPrevMonth = current?.opening ?? null;
    const availableCapital = current?.closing;
    const fmt = embedded ? mobileDollars : webDollars;

    const getProjected = (typeOptions: readonly string[]) => {
        if (!metrics) return 0;
        return typeOptions.reduce((acc, t) => {
            const row = metrics.projected.find(r => r.type === t);
            return acc + Number(row?.total_projected || 0);
        }, 0);
    };

    const getCollected = (typeOptions: readonly string[]) => {
        if (!metrics) return { paid: 0, fines: 0 };
        return typeOptions.reduce((acc, t) => {
            const row = metrics.collected.find(r => r.type === t);
            return {
                paid: acc.paid + Number(row?.total_collected || 0),
                fines: acc.fines + Number(row?.total_fines || 0)
            };
        }, { paid: 0, fines: 0 });
    };

    const getSettled = (typeOptions: readonly string[]) => typeOptions.reduce((acc, type) => {
        const row = metrics?.settled?.find(item => item.type === type);
        return { paid: acc.paid + Number(row?.total_settled || 0), fines: acc.fines + Number(row?.total_fines || 0) };
    }, { paid: 0, fines: 0 });

    const metricFor = (types: readonly string[]) => {
        const cash = getCollected(types).paid;
        const settled = getSettled(types).paid;
        return { proj: getProjected(types), cash, settled, coll: cash + settled };
    };
    const cuotas = metricFor(CHARGE_TYPE_ALIASES.cuota);
    const agasajos = metricFor(CHARGE_TYPE_ALIASES.agasajo);
    const capital = metricFor(CHARGE_TYPE_ALIASES.loanCapital);
    const interes = {
        ...metricFor(CHARGE_TYPE_ALIASES.loanInterest),
    };
    const gestion = metricFor(CHARGE_TYPE_ALIASES.adminFee);
    const multasCongeladas = metricFor(CHARGE_TYPE_ALIASES.fine);
    const otros = {
        proj: (metrics?.projected || []).reduce((sum, row) => sum + (KNOWN_CHARGE_TYPES.has(row.type) ? 0 : Number(row.total_projected || 0)), 0),
        cash: (metrics?.collected || []).reduce((sum, row) => sum + (KNOWN_CHARGE_TYPES.has(row.type) ? 0 : Number(row.total_collected || 0)), 0),
        settled: (metrics?.settled || []).reduce((sum, row) => sum + (KNOWN_CHARGE_TYPES.has(row.type) ? 0 : Number(row.total_settled || 0)), 0),
    };
    const otherCovered = otros.cash + otros.settled;

    // "Multas" combina dos cosas, igual que en el resumen anual (ver yMultas más abajo):
    // el recargo embebido en el pago de otro cargo (total_fines) MÁS lo cobrado en
    // cuotas propias de tipo 'fine' (multas congeladas del panel de Suspensión que se
    // liquidaron este mes) -- sin sumar esto último, la tarjeta mensual mostraba menos
    // de lo que realmente se cobró por mora en el mes.
    const cashFines = (metrics?.collected || []).reduce((acc, r) => acc + Number(r.total_fines || 0), 0) + multasCongeladas.cash;
    const settledFines = (metrics?.settled || []).reduce((acc, r) => acc + Number(r.total_fines || 0), 0) + multasCongeladas.settled;
    const totalFines = cashFines + settledFines;
    const monthlySimulation = metrics?.interestSimulation?.monthly;
    const hasMonthlySimulation = Math.abs(monthlySimulation?.collected || 0) > 0.009 || Math.abs(monthlySimulation?.planned || 0) > 0.009;
    const displayedInterestMonth = Math.max(0, interes.coll + (monthlySimulation?.collected || 0));
    const displayedInterestExpectedMonth = Math.max(0, interes.proj + (monthlySimulation?.planned || 0));
    const monthlyDisbursed = metrics?.global.monthlyDisbursed || 0;
    const remainingBalance = metrics?.global.remainingBalance || 0;
    const totalProjectedMonth = cuotas.proj + agasajos.proj + capital.proj + interes.proj + gestion.proj + multasCongeladas.proj + otros.proj;
    const totalCashAssigned = cuotas.cash + agasajos.cash + capital.cash + interes.cash + gestion.cash + cashFines + otros.cash;
    const totalSettled = cuotas.settled + agasajos.settled + capital.settled + interes.settled + gestion.settled + settledFines + otros.settled;
    const totalCoveredMonth = totalCashAssigned + totalSettled;
    const cashReconciliation = metrics?.cashReconciliation;
    const monthlyCash = cashReconciliation?.voucherTotal ?? totalCashAssigned;
    const pctOverall = totalProjectedMonth > 0 ? Math.min((totalCoveredMonth / totalProjectedMonth) * 100, 100) : 0;
    const conceptVisible = (key: string, ...values: number[]) => groupConfig === undefined || !!groupConfig[key]?.enabled || values.some(value => Math.abs(value) > 0.009);
    const loansVisible = conceptVisible('loans', monthlyDisbursed, remainingBalance, capital.coll, capital.proj, displayedInterestMonth, displayedInterestExpectedMonth);

    // Yearly helpers
    const getYearlyCollected = (types: readonly string[]) => {
        if (!metrics?.yearlyBreakdown) return 0;
        return types.reduce((acc, t) => {
            const row = metrics.yearlyBreakdown.find(r => r.type === t);
            return acc + Number(row?.total || 0);
        }, 0);
    };
    const getYearlySettled = (types: readonly string[]) => types.reduce((sum, type) =>
        sum + Number(metrics?.yearlySettled?.find(row => row.type === type)?.total_settled || 0), 0);
    const getYearlyBilled = (types: readonly string[]) => {
        if (!metrics?.yearlyBilled) return 0;
        return types.reduce((acc, t) => {
            const row = metrics.yearlyBilled.find(r => r.type === t);
            return acc + Number(row?.total_billed || 0);
        }, 0);
    };
    const getYearlyFinesTotal = () => {
        if (!metrics?.yearlyBreakdown) return 0;
        return metrics.yearlyBreakdown.reduce((acc, r) => acc + Number(r.total_fines || 0), 0);
    };
    const getYearlySettledFinesTotal = () => (metrics?.yearlySettled || []).reduce(
        (sum, row) => sum + Number(row.total_fines || 0), 0,
    );

    // Agasajo se factura como un fondo con meta fija por socio, no una cuota recurrente
    // indefinida: una vez que no queda saldo pendiente (proj === 0) y el grupo sí llegó a
    // facturar agasajo en algún momento del año (billed > 0), el fondo quedó completo.
    const agasajoYearBilled = getYearlyBilled(CHARGE_TYPE_ALIASES.agasajo);
    // Un fondo completo no debe ocultar un cobro ocurrido en el mes seleccionado.
    const agasajoFullyPaid = agasajos.proj === 0 && agasajos.coll < 0.01 && agasajoYearBilled > 0;

    const errorNotice = (text: string) => (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-4 py-2 text-sm text-slate-700">
            {text}
            <button type="button" className="min-h-11 font-bold text-[#1E4D2B]" onClick={retry}>Reintentar</button>
        </div>
    );
    return (
        <div className="mx-auto max-w-7xl space-y-4 pb-8 [overflow-anchor:none]">
            {embedded ? (
                <div className="space-y-2">
                    <div role="group" aria-label="Informes" className="flex rounded-2xl bg-[#E5EAE3] p-1">
                        {([['month', 'Resumen'], ['entries', 'Movimientos'], ['year', 'Año']] as const).map(([id, label]) => (
                            <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}
                                className="min-h-11 min-w-0 flex-auto rounded-xl px-1.5 text-sm font-bold text-[#435448] aria-pressed:bg-white aria-pressed:text-[#19472D] aria-pressed:shadow-sm">{label}</button>
                        ))}
                    </div>
                    {section === 'month' && <div className="flex items-center justify-between text-[#19472D]">
                        <button aria-label="Mes anterior" disabled={selectedMonthIndex === 0} onClick={() => navigateMonth('prev')} className="grid size-11 place-items-center rounded-xl active:bg-white disabled:opacity-25"><ArrowLeft size={20} /></button>
                        <h2 className="font-display text-xl font-bold">{MONTH_NAMES[selectedMonthIndex]} {selectedYear}</h2>
                        <button aria-label="Mes siguiente" disabled={selectedMonthIndex === 11} onClick={() => navigateMonth('next')} className="grid size-11 place-items-center rounded-xl active:bg-white disabled:opacity-25"><ArrowRight size={20} /></button>
                    </div>}

                </div>
            ) : (
            <div>
                <h2 className="text-3xl font-black text-slate-800 tracking-tighter flex items-center gap-3">
                    <TrendingUp className="w-8 h-8 text-emerald-600" />
                    Resumen Financiero
                </h2>
                <p className="text-slate-500 font-medium mt-1">Métricas avanzadas, liquidez global y rendimiento proyectado mensual.</p>
            </div>
            )}

            {ledgerFailed && (!embedded || section !== 'year') && errorNotice('No se pudo consultar el saldo de caja.')}
            {!metrics && !isLoading && (!embedded || section !== 'entries') && errorNotice('No se pudieron cargar los cargos del ciclo.')}
            {embedded && section !== 'entries' && isLoading && (
                <div role="status" className="min-h-60 rounded-3xl bg-white p-4 text-sm text-[#526357]">
                    Actualizando cargos…
                </div>
            )}
            {(!embedded || section === 'month') && metrics?.chargeCoverage && <ChargeCoverage rows={metrics.chargeCoverage}
                period={monthString}
                label={'Cargos de ' + MONTH_NAMES[selectedMonthIndex].toLowerCase() + ' ' + selectedYear}
                fmt={fmt} refresh={retry} />}
            {(!embedded || section === 'month') && <div className={embedded ? 'space-y-3' : 'grid grid-cols-1 sm:grid-cols-3 gap-3'}>
                {embedded ? (
                    <section className="overflow-hidden rounded-[24px] bg-[#19472D] text-white">
                        <div className="px-5 pt-4">
                            <p className="text-xs font-bold uppercase tracking-widest text-[#F4D99B]">Saldo por movimientos de {selectedYear}</p>
                            <p className="mt-1 break-words font-display text-3xl font-extrabold tabular-nums">{current ? fmt(current.closing) : '—'}</p>
                            <p className="text-sm text-white/85">Al iniciar el mes {current ? fmt(current.opening) : '—'}</p>
                            <p className="mt-2 text-sm text-white/85">Solo movimientos desde enero, por fecha de ingreso o salida.</p>
                            <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-white/20 py-3">
                                <div><dt className="text-sm text-white/85">Entradas</dt><dd className="break-words text-lg font-bold tabular-nums">{current ? fmt(current.income) : '—'}</dd></div>
                                <div><dt className="text-sm text-white/85">Salidas</dt><dd className="break-words text-lg font-bold tabular-nums">{current ? fmt(current.outflow) : '—'}</dd></div>
                            </dl>
                        </div>
                        <button disabled={!current} onClick={() => setShowLiquidityModal(true)} className="flex min-h-12 w-full items-center justify-between bg-black/10 px-5 text-sm font-bold disabled:opacity-60">
                            Detalle y ajustes de caja <ArrowRight size={18} aria-hidden />
                        </button>
                    </section>
                ) : (
                <div
                    onClick={() => current && setShowLiquidityModal(true)}
                    className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 relative overflow-hidden shadow-xl shadow-slate-900/10 text-left transition-all hover:scale-[1.01] active:scale-95 group/card cursor-pointer select-none"
                >
                    <div className="absolute -right-6 -top-6 w-28 h-28 bg-emerald-500/20 blur-3xl rounded-full mix-blend-screen pointer-events-none group-hover/card:bg-emerald-500/30 transition-all" />
                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-2">
                            <span className="bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-md tracking-widest uppercase">
                                Capital Disponible
                            </span>
                            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center group-hover/card:bg-emerald-500 group-hover/card:text-white transition-all">
                                <Plus className="w-4 h-4" />
                            </div>
                        </div>
                        <p className="text-3xl font-black text-white mt-2 tracking-tighter">
                            {availableCapital === undefined ? '—' : fmt(availableCapital)}
                        </p>
                        <p className="text-[10px] font-medium text-slate-400 mt-1">
                            Arrastre: {(carryoverPrevMonth === null) ? '...' : fmt(carryoverPrevMonth)} + (Ingresos {MONTH_NAMES[selectedDate.getMonth()]} − Admin − Préstamos − Movimientos − Devoluciones)
                        </p>
                        <div className="mt-3 flex items-center gap-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/card:opacity-100">
                            <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Ver detalle y ajustes</span>
                            <ArrowRight className="w-3 h-3 text-emerald-400" />
                        </div>
                    </div>
                </div>
                )}
                {embedded && loansVisible && metrics && <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E4E1D6] bg-white p-4 text-sm text-[#46574C]">
                    <div><dt>Prestado</dt><dd className="mt-1 break-words text-lg font-bold tabular-nums text-[#13251A]">{fmt(monthlyDisbursed)}</dd></div>
                    <div><dt>Por recuperar</dt><dd className="mt-1 break-words text-lg font-bold tabular-nums text-[#13251A]">{fmt(remainingBalance)}</dd></div>
                </dl>}
                {!embedded && loansVisible && metrics && <>
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                    <p className="text-rose-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                        <ArrowRight className="w-3.5 h-3.5" /> Prestado en {MONTH_NAMES[selectedDate.getMonth()]}
                    </p>
                    <p className="text-3xl font-black text-slate-800 mt-2 tracking-tighter">{isLoading ? '...' : fmt(monthlyDisbursed)}</p>
                    <p className="text-[10px] font-medium text-slate-500 mt-1">Capital entregado en préstamos este mes.</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                    <p className="text-sky-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                        <Landmark className="w-3.5 h-3.5" /> Saldo Pendiente Préstamos
                    </p>
                    <p className="text-3xl font-black text-slate-800 mt-2 tracking-tighter">{isLoading ? '...' : fmt(remainingBalance)}</p>
                    <p className="text-[10px] font-medium text-slate-500 mt-1">Capital que falta por recuperar en préstamos activos.</p>
                </div>
                </>}
            </div>}

            {/* Estado de cuenta de la caja: cada pago, préstamo y movimiento con el saldo que dejó. */}
            {groupId && !ledgerFailed && (!embedded || section === 'entries') && (
                <CashStatement
                    groupId={groupId}
                    year={selectedYear}
                    monthIndex={selectedMonthIndex}
                    data={statement}
                    onNavigate={navigateMonth}
                    onChanged={() => setMetricsRefreshKey(k => k + 1)}
                />
            )}

            {embedded && section === 'year' && metrics?.chargeCoverage && <ChargeCoverage rows={metrics.chargeCoverage} period={String(selectedYear)} label={'Cargos de ' + selectedYear} fmt={fmt} refresh={retry} />}
            {embedded && section === 'year' && annualAction}
            {(!embedded || section !== 'entries') && <CollectionDetail collapsed={embedded && !!metrics?.chargeCoverage}>
            {/* SECTION 2: Monthly Performance */}
            {(!embedded || section === 'month') && (isLoading || metrics) && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                {embedded ? <h3 className="px-4 pt-4 text-lg font-bold text-[#13251A]">Cobros del mes</h3> : (
                <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                    <button onClick={() => navigateMonth('prev')} disabled={selectedMonthIndex === 0} className="flex h-11 w-11 items-center justify-center hover:bg-white hover:shadow-sm rounded-xl transition-all text-slate-500 hover:text-slate-800 border border-transparent hover:border-slate-200 disabled:opacity-30">
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-3">
                        <Calendar className="w-4 h-4 text-emerald-600" />
                        <h3 className="text-sm font-black text-slate-700 tracking-tight">{monthLabel}</h3>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">|</span>
                        <span className="hidden text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:inline">Proyectado vs Real</span>
                    </div>
                    <button onClick={() => navigateMonth('next')} disabled={selectedMonthIndex === 11} className="flex h-11 w-11 items-center justify-center hover:bg-white hover:shadow-sm rounded-xl transition-all text-slate-500 hover:text-slate-800 border border-transparent hover:border-slate-200 disabled:opacity-30">
                        <ArrowRight className="w-4 h-4" />
                    </button>
                </div>
                )}
                {isLoading ? (
                    <div className="h-40 flex items-center justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500" />
                    </div>
                ) : (
                    <div className={embedded ? 'px-4 pb-2' : 'p-5'}>
                        {embedded ? <div className="pb-3 pt-2">
                            <div className="flex flex-wrap items-baseline justify-between gap-1">
                                <span className="font-display text-xl font-bold text-[#19472D]">{fmt(totalCoveredMonth)} registrados</span>
                                <span className="text-sm text-[#536358]">de {fmt(totalProjectedMonth)} previstos</span>
                            </div>
                            {totalProjectedMonth > 0 && <div className="my-2 h-2 overflow-hidden rounded-full bg-[#E8EEE9]">
                                <div className="h-full rounded-full bg-[#387946]" style={{ width: `${pctOverall}%` }} />
                            </div>}
                            <p className="text-sm text-[#536358]">Por fecha del comprobante{totalSettled > 0 ? ` · Ahorro previo ${fmt(totalSettled)}` : ''}</p>
                        </div> : <>
                        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                            <div className="flex items-center gap-2">
                                <Target className="w-4 h-4 text-slate-400" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Previsto del mes</span>
                                <span className="text-lg font-black text-slate-600 tracking-tighter ml-1">{fmt(totalProjectedMonth)}</span>
                            </div>
                            <div className="h-2 w-full flex-1 overflow-hidden rounded-full bg-slate-100 sm:w-auto">
                                <div className={`h-full rounded-full transition-all duration-1000 ${pctOverall >= 100 ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${Math.max(pctOverall, 2)}%` }} />
                            </div>
                            <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">Recaudado / liquidado</span>
                                <span className="text-lg font-black text-emerald-700 tracking-tighter ml-1">{fmt(totalCoveredMonth)}</span>
                            </div>
                        </div>
                        <p className="-mt-2 mb-4 text-xs text-slate-600">Comprobantes {fmt(monthlyCash)} · Ahorro previo {fmt(totalSettled)}</p>
                        </>}
                        {/* Filas completas: la última fila se reparte el ancho (5 tarjetas = 3 + 2, nunca un hueco). */}
                        <div className={embedded ? 'block' : 'flex flex-wrap gap-3 [&>*]:min-w-[240px] [&>*]:flex-1 [&>*]:basis-[calc(33.333%-0.5rem)]'}>
                            {conceptVisible('fees', cuotas.coll, cuotas.proj) && <CompactMetric icon={DollarSign} label="Cuotas" proj={cuotas.proj} coll={cuotas.coll} cash={cuotas.cash} settled={cuotas.settled} color={{ bg: 'bg-emerald-50', text: 'text-emerald-500', bar: 'bg-emerald-400' }} />}
                            {conceptVisible('loans', capital.coll, capital.proj, displayedInterestMonth, displayedInterestExpectedMonth) && <CompactMetric icon={Landmark} label={embedded ? "Capital de préstamos" : "Capital Préstamos"} proj={capital.proj} coll={capital.coll} cash={capital.cash} settled={capital.settled} color={{ bg: 'bg-sky-50', text: 'text-sky-500', bar: 'bg-sky-400' }} />}
                            {conceptVisible('loans', capital.coll, capital.proj, displayedInterestMonth, displayedInterestExpectedMonth) && <CompactMetric icon={Percent} label={embedded ? "Intereses" : "Interés Préstamos"} proj={displayedInterestExpectedMonth} coll={displayedInterestMonth} cash={interes.cash} settled={interes.settled} color={{ bg: 'bg-amber-50', text: 'text-amber-500', bar: 'bg-amber-400' }} onClick={() => setShowInterestAdjustments(true)} simulation={hasMonthlySimulation} showBreakdown={false} />}
                            {conceptVisible('agasajo', agasajos.coll, agasajos.proj, agasajoYearBilled) && <CompactMetric icon={Gift} label="Agasajos" proj={agasajos.proj} coll={agasajos.coll} cash={agasajos.cash} settled={agasajos.settled} color={{ bg: 'bg-violet-50', text: 'text-violet-500', bar: 'bg-violet-400' }} paidOff={agasajoFullyPaid} paidOffAmount={agasajoYearBilled} />}
                            {conceptVisible('adminFee', gestion.coll, gestion.proj) && <CompactMetric icon={Briefcase} label={embedded ? "Gestión" : "Gastos Admin"} proj={gestion.proj} coll={gestion.coll} cash={gestion.cash} settled={gestion.settled} color={{ bg: 'bg-slate-100', text: 'text-slate-400', bar: 'bg-slate-400' }} />}
                            {(Math.abs(otros.proj) > 0.009 || Math.abs(otherCovered) > 0.009) && <CompactMetric icon={Banknote} label="Otros cobros" proj={otros.proj} coll={otherCovered} cash={otros.cash} settled={otros.settled} color={{ bg: 'bg-slate-100', text: 'text-slate-600', bar: 'bg-slate-500' }} />}
                            {totalFines > 0 && (
                                <div className="bg-rose-50/60 rounded-2xl border border-rose-100 p-4">
                                    <div className="flex items-center gap-2.5 mb-3">
                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-100"><AlertTriangle className="w-4 h-4 text-rose-500" /></div>
                                        <span className="text-[11px] font-black uppercase tracking-widest text-rose-600 leading-tight">Multas</span>
                                    </div>
                                    <span className="text-xl font-black text-rose-700 tracking-tight">+{fmt(totalFines)}</span>
                                    <p className="text-[10px] font-semibold text-rose-600 mt-1.5">Comprobantes {fmt(cashFines)} · Liquidaciones {fmt(settledFines)}</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>)}


            {/* SECTION 3: Yearly Accumulated — collected / expected */}
            {(!embedded || section === 'year') && !isLoading && metrics?.yearlyBreakdown && (() => {
                const yCuotasCash = getYearlyCollected(CHARGE_TYPE_ALIASES.cuota);
                const yCuotasSettled = getYearlySettled(CHARGE_TYPE_ALIASES.cuota);
                const yCuotas = yCuotasCash + yCuotasSettled;
                const yCuotasExp = getYearlyBilled(CHARGE_TYPE_ALIASES.cuota);
                const yInteresCash = getYearlyCollected(CHARGE_TYPE_ALIASES.loanInterest);
                const yInteresSettled = getYearlySettled(CHARGE_TYPE_ALIASES.loanInterest);
                const yInteres = yInteresCash + yInteresSettled;
                const yInteresExp = getYearlyBilled(CHARGE_TYPE_ALIASES.loanInterest);
                const yAgasajosCash = getYearlyCollected(CHARGE_TYPE_ALIASES.agasajo);
                const yAgasajosSettled = getYearlySettled(CHARGE_TYPE_ALIASES.agasajo);
                const yAgasajos = yAgasajosCash + yAgasajosSettled;
                const yAgasajosExp = getYearlyBilled(CHARGE_TYPE_ALIASES.agasajo);
                const yAdminCash = getYearlyCollected(CHARGE_TYPE_ALIASES.adminFee);
                const yAdminSettled = getYearlySettled(CHARGE_TYPE_ALIASES.adminFee);
                const yAdmin = yAdminCash + yAdminSettled;
                const yAdminExp = getYearlyBilled(CHARGE_TYPE_ALIASES.adminFee);
                const yMultasCash = getYearlyFinesTotal() + getYearlyCollected(CHARGE_TYPE_ALIASES.fine);
                const yMultasSettled = getYearlySettledFinesTotal() + getYearlySettled(CHARGE_TYPE_ALIASES.fine);
                const yFineChargesExp = getYearlyBilled(CHARGE_TYPE_ALIASES.fine);
                const yMultas = yMultasCash + yMultasSettled;
                const yTotal = yCuotas + yInteres + yAgasajos + yMultas;
                const yTotalExp = yCuotasExp + yInteresExp + yAgasajosExp + yFineChargesExp;
                const yearlySimulation = metrics.interestSimulation?.yearly;
                const hasYearlySimulation = Math.abs(yearlySimulation?.collected || 0) > 0.009 || Math.abs(yearlySimulation?.planned || 0) > 0.009;
                const displayedInterestYear = Math.max(0, yInteres + (yearlySimulation?.collected || 0));
                const displayedInterestExpectedYear = Math.max(0, yInteresExp + (yearlySimulation?.planned || 0));

                return (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <Wallet className="w-4 h-4 shrink-0 text-indigo-600" />
                                <h3 className="text-sm font-black text-slate-700 tracking-tight">Cobros y liquidaciones de {selectedDate.getFullYear()}</h3>
                                <span className="hidden text-[10px] font-bold text-slate-400 uppercase tracking-wider sm:inline">|</span>
                                <span className="w-full text-xs font-medium text-slate-600">Excluye capital de préstamos y gestión.</span>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-lg font-black text-slate-800 tracking-tighter">{fmt(yTotal)}</span>
                                <span className="text-xs font-bold text-slate-300">/</span>
                                <span className="text-sm font-semibold text-slate-600">{fmt(yTotalExp)}</span>
                            </div>
                        </div>
                        <div className={embedded ? 'px-4 pb-2' : 'flex flex-wrap gap-3 p-4 [&>*]:min-w-[150px] [&>*]:flex-1 [&>*]:basis-[calc(20%-0.75rem)]'}>
                            {conceptVisible('fees', yCuotas, yCuotasExp) && <YearlyCard icon={DollarSign} label="Cuotas" collected={yCuotas} expected={yCuotasExp} cash={yCuotasCash} settled={yCuotasSettled} color="text-emerald-600" />}
                            {conceptVisible('loans', displayedInterestYear, displayedInterestExpectedYear) && <YearlyCard icon={Percent} label="Intereses" collected={displayedInterestYear} expected={displayedInterestExpectedYear} cash={yInteresCash} settled={yInteresSettled} color="text-amber-600" onClick={() => setShowInterestAdjustments(true)} simulation={hasYearlySimulation} showBreakdown={false} />}
                            {conceptVisible('agasajo', yAgasajos, yAgasajosExp) && <YearlyCard icon={Gift} label="Agasajos" collected={yAgasajos} expected={yAgasajosExp} cash={yAgasajosCash} settled={yAgasajosSettled} color="text-violet-600" />}
                            {conceptVisible('adminFee', yAdmin, yAdminExp) && <YearlyCard icon={Briefcase} label={embedded ? "Gestión" : "Gastos Admin"} collected={yAdmin} expected={yAdminExp} cash={yAdminCash} settled={yAdminSettled} color="text-slate-500" />}
                            {(yMultas > 0 || yFineChargesExp > 0) && <div className="rounded-xl p-3 border border-rose-100 bg-rose-50/50">
                                <div className="flex items-center gap-2 mb-2">
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                                    <span className="text-[10px] font-black uppercase tracking-widest text-rose-500">Multas</span>
                                </div>
                                <span className="text-lg font-black tracking-tight text-rose-600">{fmt(yMultas)}</span>
                                {yMultasSettled > 0.009 && <p className="mt-2 text-[10px] text-rose-700">Comprobantes {fmt(yMultasCash)} · Liquidaciones {fmt(yMultasSettled)}</p>}
                            </div>}
                        </div>
                    </div>
                );
            })()}

            </CollectionDetail>}
            {groupId && showLiquidityModal && (
                <LiquidityDetailModal
                    isOpen={showLiquidityModal}
                    onClose={() => setShowLiquidityModal(false)}
                    groupId={groupId}
                    period={monthString}
                    officialCapital={availableCapital}
                    monthLabel={monthLabel}
                    onRefresh={() => setMetricsRefreshKey(k => k + 1)}
                />
            )}
            {groupId && showInterestAdjustments && <InterestAdjustmentsModal isOpen={showInterestAdjustments} onClose={() => setShowInterestAdjustments(false)} groupId={groupId} year={selectedDate.getFullYear()} />}
        </div>
    );
}
