'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChartColumn, ChevronDown, Landmark, ListRestart, Percent, RefreshCw, type LucideIcon } from 'lucide-react';
import { mobileDollars as money } from '@/lib/mobileDollars';
import type { CashStatementData } from '@/lib/cashStatement';
import { fromCents, toCents } from '@/utils/money';
import { CashStep } from '@/components/ui/CashStep';
import { lazyComponent } from '@/components/ui/lazyComponent';
import { ChargeCoverage, type CoverageRow } from './ChargeCoverage';
import CashStatement from './cash-statement/CashStatement';

const loading = <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-white">Abriendo detalle…</div>;
const History = lazyComponent(() => import('./VoucherHistoryModal'), loading);
const Adjustments = lazyComponent(() => import('./InterestAdjustmentsModal'), loading);
const Recovery = lazyComponent(() => import('./LiquidityDetailModal'), loading);
const sections = [['month', 'Resumen'], ['entries', 'Movimientos'], ['year', 'Año']] as const;
type Report = CashStatementData & {
  physical: number; capital: number; after: number; at: string; books: boolean;
  chargeCoverage: CoverageRow[];
  transfers: { month: string; amount: string }[];
};

type Bridge = Window & { __somaReports?: boolean; ReactNativeWebView?: { postMessage: (data: string) => void } };
function openNative(screen: 'cash' | 'summary' | 'funding') {
  (window as Bridge).ReactNativeWebView?.postMessage(JSON.stringify({ type: 'soma.report', screen }));
}

function Action({ icon: Icon, children, onClick }: { icon: LucideIcon; children: ReactNode; onClick: () => void }) {
  return <button className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold active:bg-[#EFF4EE]" onClick={onClick}>
    <Icon size={19} aria-hidden /><span className="flex-1">{children}</span><ArrowRight size={17} aria-hidden />
  </button>;
}

const monthName = (year: number, month: number) => new Date(year, month, 1).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });
const startMonth = (year: number) => {
  const [localYear, month] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit' }).format().split('-').map(Number);
  return year === localYear ? month - 1 : year < localYear ? 11 : 0;
};

function ReportMonth({ year, month, choose }: { year: number; month: number; choose: (index: number) => void }) {
  const [open, toggle] = useState(false);
  const change = (index: number) => { choose(index); toggle(false); };
  const names = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return <div>
    <div className="flex items-center justify-between">
      <button className="grid size-11 place-items-center disabled:opacity-25" disabled={!month} aria-label="Mes anterior" onClick={() => change(month - 1)}><ArrowLeft size={19}/></button>
      <button aria-expanded={open} onClick={() => toggle(!open)} className="flex min-h-11 items-center gap-2 font-display text-lg font-bold">
        {names[month]} {year}<ChevronDown size={16} className={open ? 'rotate-180' : ''}/>
      </button>
      <button className="grid size-11 place-items-center disabled:opacity-25" disabled={month === 11} aria-label="Mes siguiente" onClick={() => change(month + 1)}><ArrowRight size={19}/></button>
    </div>
    {open && <div className="grid grid-cols-4 gap-1 rounded-2xl bg-white p-2">
      {names.map((name, index) => <button key={name} aria-label={name} aria-pressed={index === month} onClick={() => change(index)}
        className="min-h-11 rounded-xl text-sm font-bold aria-pressed:bg-[#19472D] aria-pressed:text-white">{name.slice(0, 3)}</button>)}
    </div>}
  </div>;
}

export default function MobileReports({ groupId, year, loans, annualAction }: {
  groupId: string; year: number; loans: boolean; annualAction: ReactNode;
}) {
  const [section, select] = useState<typeof sections[number][0]>('month');
  const [month, choose] = useState(() => startMonth(year));
  const [visited, setVisited] = useState(false);
  const navigate = (key: typeof sections[number][0]) => {
    if (key === 'entries') setVisited(true);
    select(key);
  };
  const [panel, show] = useState<'recovery' | 'simulation' | 'history' | null>(null);
  const [report, setReport] = useState<Report>();
  const [revision, update] = useState(0);
  const [loaded, finish] = useState(-1);
  const [failed, fail] = useState(false);
  const refresh = () => update(n => n + 1);
  useEffect(() => {
    const changed = (event: Event) => {
      if ((event as CustomEvent).detail?.groupId === groupId) refresh();
    };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    const events = ['annual-closeout-payouts-changed', 'admin-fee-payouts-changed'];
    events.forEach(e => window.addEventListener(e, changed));
    document.addEventListener('visibilitychange', visible);
    return () => {
      events.forEach(e => window.removeEventListener(e, changed));
      document.removeEventListener('visibilitychange', visible);
    };
  }, [groupId]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = window.setTimeout(() => {
      controller.abort();
      fail(true);
      finish(revision);
    }, 15000);
    fetch(`/api/admin/charges/group/${groupId}/cash-statement/${year}?report=1`, { signal, cache: 'no-store' })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data: Report = await res.json();
        if (data.year !== year || data.months.length !== 12 || !Array.isArray(data.entries) ||
            !Array.isArray(data.chargeCoverage) || !Array.isArray(data.transfers) ||
            ![data.physical, data.capital].every(Number.isFinite)) throw new Error();
        if (!signal.aborted) { setReport(data); fail(false); }
      })
      .catch(() => { if (!signal.aborted) fail(true); })
      .finally(() => { window.clearTimeout(timeout); if (!signal.aborted) finish(revision); });
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [groupId, year, revision]);

  const busy = loaded !== revision;
  const native = typeof window !== 'undefined' && (window as Bridge).__somaReports;
  const current = report?.months[month];
  const annual = section === 'year';
  const rows = report?.chargeCoverage ?? [];
  const capital = rows.filter(r => r.type === 'loan_capital' || r.type === 'loan_payment');
  const pending = capital.reduce((sum, r) => sum + toCents(r.billed) - toCents(r.paid), 0);
  const hasLoans = loans || capital.length > 0 || rows.some(r => r.type === 'loan_interest');
  const settled = report?.transfers.find(t => t.month === current?.month)?.amount;
  const lent = report?.entries.reduce((sum, e) => e.kind === 'loan' && e.month === current?.month ? sum - toCents(e.amount) : sum, 0) ?? 0;
  const active = report?.entries.some(e => e.month === current?.month);
  return <div className="mx-auto max-w-xl space-y-3 pb-6 text-[#19472D] [overflow-anchor:none]">
    <div role="group" aria-label="Informes" className="flex rounded-2xl bg-[#E5EAE3] p-1">
      {sections.map(([key, title]) => <button key={key} aria-pressed={section === key} onClick={() => navigate(key)}
        className="min-h-11 min-w-0 flex-auto rounded-xl px-1 text-sm font-bold aria-pressed:bg-white aria-pressed:shadow-sm">{title}</button>)}
    </div>
    {failed && !busy && <div role="alert" className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-950">
      {report ? 'No pudimos actualizar. Ves la última consulta.' : 'No pudimos cargar los reportes.'}
      <button onClick={refresh} className="ml-2 min-h-11 font-bold underline">Reintentar</button>
    </div>}
    {busy && <p role="status" className={report ? 'sr-only' : 'p-6'}>Actualizando reportes…</p>}
    {report && current && <>
      {section === 'month' && <>
        <section className="overflow-hidden rounded-3xl bg-[#19472D] text-white">
          <div className="px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#F4D99B]">Saldo esperado en caja</h2>
              <span className="text-xs">{new Date(report.at).toLocaleDateString('es-EC', {timeZone: 'America/Guayaquil'})}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
              <p className="break-words font-display text-3xl font-extrabold tabular-nums">{money(report.physical)}</p>
              {native && <button onClick={() => openNative('cash')} className="flex min-h-11 items-center gap-1 rounded-xl bg-white/10 px-3 text-sm font-bold">Comprobar saldo <ArrowRight size={15} /></button>}
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-1 border-t border-white/20 pt-2 text-sm"><span>Capital sin gestión</span><strong>{money(report.capital)}</strong></div>
          </div>
        </section>
      </>}
      {!annual && <ReportMonth key={section} year={year} month={month} choose={choose}/>}
      {section !== 'entries' && <ChargeCoverage rows={rows} period={annual ? String(year) : current.month}
        label={annual ? 'Cargos de ' + year : 'Cargos del mes'} fmt={money} refresh={refresh} busy={busy} />}
      {section === 'month' && <section className="rounded-3xl bg-white px-4 pt-4 text-sm">
        {active ? <dl className="grid grid-cols-2 gap-3 tabular-nums">
          {([['Entradas', current.income], ['Salidas', current.outflow]] as const).map(([name, value]) =>
            <div key={name}><dt className="text-[#536358]">{name}</dt><dd className="break-words text-lg font-bold">{money(value)}</dd></div>)}
        </dl> : <p className="font-bold">Sin entradas ni salidas en {new Date(year, month, 1).toLocaleString('es-EC', { month: 'long' })}</p>}
        {month === 0 && current.opening !== 0 && <p className="mt-1 text-[#536358]">Saldo al iniciar el año: {money(current.opening)}</p>}
        {Number(settled) > 0 && <p className="mt-2">Se aplicaron {money(Number(settled))} de ahorro previo sin entrada de efectivo.</p>}
        <button className="mt-3 flex min-h-12 w-full items-center justify-between border-t border-[#EBEFEA] font-bold" onClick={() => navigate('entries')}>Ver movimientos <ArrowRight size={17}/></button>
      </section>}
      {section === 'month' && (lent !== 0 || pending > 0) && <dl className="space-y-2 rounded-2xl bg-white p-4 text-sm">
        {lent !== 0 && <div className="flex flex-wrap justify-between"><dt>Prestado este mes</dt><dd className="font-bold">{money(fromCents(lent))}</dd></div>}
        {pending > 0 && <div className="flex flex-wrap justify-between"><dt>{capital.some(r => r.type === 'loan_payment') ? 'Cuotas de préstamo pendientes hoy' : 'Capital pendiente hoy'}</dt><dd className="font-bold">{money(fromCents(pending))}</dd></div>}
      </dl>}
      {visited && <div hidden={section !== 'entries'} className="space-y-3">
        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 text-sm font-bold">
          <button onClick={() => show('history')} className="flex min-h-14 flex-1 flex-col items-center justify-start gap-1 py-1"><Landmark size={18}/><span>Historial<br/>de pagos</span></button>
          <button onClick={() => show('recovery')} className="flex min-h-14 flex-1 flex-col items-center justify-start gap-1 py-1 border-x border-[#EBEFEA]"><ListRestart size={18}/><span>Devoluciones<br/>y ajustes</span></button>
          <button aria-label="Actualizar movimientos" disabled={busy} className="grid size-11 shrink-0 place-items-center" onClick={refresh}><RefreshCw size={18} className={busy ? 'animate-spin' : undefined}/></button>
        </div>
        <CashStatement groupId={groupId} year={year} monthIndex={month} data={report} onChanged={refresh}/>
      </div>}
      {annual && <>
        <div className="divide-y divide-[#EBEFEA] rounded-2xl bg-white">
          {native && <Action icon={ChartColumn} onClick={() => openNative('summary')}>Resultados del grupo</Action>}
          {native && report.books && <Action icon={Landmark} onClick={() => openNative('funding')}>Origen de los fondos</Action>}
          {hasLoans && <Action icon={Percent} onClick={() => show('simulation')}>Simular intereses</Action>}
        </div>
        {report.after !== 0 && <p className="px-2 text-sm">Después de diciembre el saldo cambió en {money(report.after)}.</p>}
        {annualAction}
      </>}
      {panel === 'history' && <><CashStep onBack={() => show(null)}/><History isOpen groupId={groupId} refreshTrigger={revision} onClose={() => show(null)} onVoucherDeleted={refresh}/></>}
      {panel === 'recovery' && <Recovery isOpen groupId={groupId} period={current.month} monthLabel={monthName(year, month)} officialCapital={current.closing} onClose={() => show(null)} onRefresh={refresh}/>}
      {panel === 'simulation' && <Adjustments isOpen groupId={groupId} year={year} onClose={() => show(null)}/>}
    </>}
  </div>;
}
