import { BriefcaseBusiness, ChevronDown, Landmark, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { mobileDollars } from '@/lib/mobileDollars';
import { toCents } from '@/utils/money';
import type { CoverageRow } from './ChargeCoverage';

type Receipt = { day: string; via: 'payment' | 'savings'; amount: string };
type Payout = {
  period: string; day: string; recipient: string | null; total: string; matched: boolean;
  paid: string; savings: string; fund: string; outstanding: string;
};
export type Destinations = {
  toFund: boolean;
  fines: (Receipt & { concept: string; member: string | null })[];
  administration?: {
    automatic: boolean; since: string | null; recipient: string | null;
    payouts: Payout[];
    unsettled: { period: string; total: string; paid: string; cut: string | null }[];
    receipts: (Receipt & { period: string })[];
  };
};

const fmt = (cents: number) => mobileDollars(cents / 100);
const sum = <T,>(rows: T[], field: (row: T) => string) => rows.reduce((n, r) => n + toCents(field(r)), 0);
const date = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric' });
const day = (iso: string) => date.format(new Date(iso + 'T12:00:00'));
const month = (iso: string) => new Date(iso + '-01T12:00:00').toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });
const titles: Record<string, string> = {
  fee: 'Cuota', agasajo: 'Agasajo', adminFee: 'Administración', fine: 'Multa independiente',
  loan_interest: 'Interés del préstamo', loan_capital: 'Capital del préstamo', loan_payment: 'Préstamo',
  extra_activity: 'Actividad', extra_savings: 'Ahorro extra',
};

function Line({ title, cents }: { title: string; cents: number }) {
  return <div className="flex justify-between gap-3 py-1"><span>{title}</span><strong className="tabular-nums">{fmt(cents)}</strong></div>;
}

function Section({ icon: Icon, title, hint, amount, children }: {
  icon: LucideIcon; title: string; hint: string; amount: number; children: ReactNode;
}) {
  return <details className="group/report">
    <summary className="flex min-h-16 cursor-pointer list-none items-center gap-2 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#EFF4EE]"><Icon size={18} aria-hidden /></span>
      <span className="min-w-0 flex-1"><strong className="block">{title}</strong><span className="text-xs text-[#536358]">{hint}</span></span>
      <strong className="text-base tabular-nums">{fmt(amount)}</strong>
      <ChevronDown size={16} className="shrink-0 group-open/report:rotate-180" aria-hidden />
    </summary>
    <div className="space-y-3 border-t border-[#EBEFEA] py-3 text-[#344D3D]">{children}</div>
  </details>;
}

function Settlement({ payout: p }: { payout: Payout }) {
  const advanced = toCents(p.savings) + toCents(p.fund);
  const pending = toCents(p.outstanding);
  return <div className="border-t border-[#EBEFEA] pt-2">
    <Line title={day(p.day) + ' · ' + month(p.period)} cents={toCents(p.total)} />
    <p className="break-words">{p.recipient || 'Administración'}</p>
    <p className={p.matched ? 'text-emerald-800' : 'font-semibold text-amber-900'}>
      {p.matched ? 'Ingreso personal verificado' : 'Revisar el ingreso en la cuenta personal'}
    </p>
    <Line title="Pagado al corte" cents={toCents(p.paid)} />
    {advanced > 0 && <>
      <Line title="Anticipo del ahorro" cents={toCents(p.savings)} />
      <Line title="Anticipo del grupo" cents={toCents(p.fund)} />
      <Line title="Recuperado desde el corte" cents={advanced - pending} />
      <Line title="Por recuperar" cents={pending} />
    </>}
  </div>;
}

export function ReportDestinations({ data, coverage, period }: {
  data: Destinations; coverage: CoverageRow[]; period: string;
}) {
  const admin = data.administration;
  const charges = coverage.filter(row => row.type === 'adminFee' && row.period.startsWith(period));
  const billed = sum(charges, r => r.billed);
  const paid = sum(charges, r => r.paid);
  const payouts = admin?.payouts.filter(p => p.period.startsWith(period)) ?? [];
  const sent = sum(payouts, p => p.total);
  const waiting = admin?.unsettled.filter(p => p.period.startsWith(period)) ?? [];
  const eligible = waiting.filter(p => admin?.automatic && admin.since && p.period >= admin.since);
  const next = eligible.flatMap(p => p.cut ? [p.cut] : []).sort()[0];
  const receipts = admin?.receipts.filter(r => r.period.startsWith(period)) ?? [];
  const fines = data.fines.filter(f => f.day.startsWith(period));
  const collected = sum(fines, f => f.amount);
  const cash = sum(fines.filter(f => f.via === 'payment'), f => f.amount);
  if (!collected && !(admin && (billed || sent))) return null;
  return <section aria-label="Destino del dinero" className="divide-y divide-[#EBEFEA] rounded-3xl bg-white px-4 text-sm">
    {admin && (billed > 0 || sent > 0) && <Section icon={BriefcaseBusiness} title="Administración" amount={paid}
      hint={sent ? fmt(sent) + ' transferidos' : 'Cobrado de ' + fmt(billed)}>
      <div>
        <Line title="Generado" cents={billed} />
        <Line title="Pagado por socios" cents={paid} />
        <Line title="Pendiente de socios" cents={billed - paid} />
        <Line title="Transferido a administración" cents={sent} />
        {eligible.length > 0 && <Line title="Cobrado sin transferir" cents={sum(eligible, p => p.paid)} />}
      </div>
      {waiting.length > 0 && <div className="rounded-xl bg-[#EFF4EE] p-3">
        {!admin.automatic ? 'Transferencia automática desactivada.' :
          !eligible.length ? 'Fuera del período de transferencia automática.' :
          !admin.recipient ? 'Revisa la cuenta de destino. No está activa.' :
          <>
            <strong className="block break-words">{admin.recipient}</strong>
            {next && <span>Corte previsto el {day(next)} desde las 08:00 de Ecuador.</span>}
          </>}
      </div>}
      {receipts.length > 0 && <details>
        <summary className="cursor-pointer py-2 font-semibold">Fechas de cobro y meses cubiertos</summary>
        {receipts.map((r, i) => <Line key={i} title={day(r.day) + ' · ' + month(r.period) + (r.via === 'savings' ? ' · Ahorro' : '')} cents={toCents(r.amount)} />)}
      </details>}
      {payouts.map((p, i) => <Settlement key={i} payout={p} />)}
    </Section>}
    {collected > 0 && <Section icon={Landmark} title="Multas cobradas" hint={data.toFund ? 'Al Fondo SOMA' : 'En la caja del grupo'} amount={collected}>
      <div>
        <Line title="En comprobantes" cents={cash} />
        <Line title="Con ahorro" cents={collected - cash} />
        <Line title={data.toFund ? 'Al Fondo SOMA' : 'En la caja del grupo'} cents={collected} />
      </div>
      <p className="text-xs">Por fecha de cobro. Incluye las multas independientes y las que forman parte de otros pagos.</p>
      <ul className="divide-y divide-[#EBEFEA]">
        {fines.map((f, i) => <li key={i} className="py-2">
          <Line title={f.member || 'Socio'} cents={toCents(f.amount)} />
          <p className="text-xs text-[#536358]">{day(f.day)} · {titles[f.concept] || 'Otro cargo'} · {f.via === 'payment' ? 'Comprobante' : 'Ahorro'}</p>
        </li>)}
      </ul>
    </Section>}
  </section>;
}
