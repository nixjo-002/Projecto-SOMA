import { RefreshCw } from 'lucide-react';
import { toCents } from '@/utils/money';

export type CoverageRow = { period: string; type: string; billed: string; paid: string };

const labels = new Map([
  ['fee', 'Cuotas'], ['Cuota', 'Cuotas'], ['adminFee', 'Gestión'], ['admin_fee', 'Gestión'],
  ['agasajo', 'Agasajo'], ['Agasajo', 'Agasajo'], ['loan_payment', 'Cuotas de préstamo'],
  ['loan_capital', 'Capital de préstamos'], ['loan_interest', 'Intereses'],
  ['fine', 'Multas'], ['extra_activity', 'Actividades'],
]);

export function ChargeCoverage({ rows, period, label, fmt, refresh, busy }: {
  rows: CoverageRow[];
  period: string;
  label: string;
  fmt: (value: number) => string;
  refresh: () => void;
  busy?: boolean;
}) {
  const amounts = new Map<string, { billed: number; paid: number }>();
  const fines = new Map<string, { paid: number; billed: number }>();
  let billed = 0;
  let paid = 0;
  for (const row of rows) {
    if (row.period !== period && !row.period.startsWith(period + '-')) continue;
    const name = labels.get(row.type) ?? 'Otros cargos';
    const line = amounts.get(name) ?? { billed: 0, paid: 0 };
    const due = toCents(row.billed);
    const covered = toCents(row.paid);
    if (!due && !covered) continue;
    if (row.type === 'fine') {
      const month = row.period.slice(0, 7);
      const part = fines.get(month) ?? { paid: 0, billed: 0 };
      part.paid += covered;
      part.billed += due;
      fines.set(month, part);
    }
    line.billed += due;
    line.paid += covered;
    amounts.set(name, line);
    billed += due;
    paid += covered;
  }
  const money = (cents: number) => fmt(cents / 100);
  return (
    <section aria-label={label} className="rounded-3xl border border-[#DDE6DC] bg-white px-4 pb-4 pt-2 text-[#153D27]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold">{label}</h3>
        <button type="button" aria-label="Actualizar reportes" disabled={busy} onClick={refresh} className="grid size-11 shrink-0 place-items-center rounded-full active:bg-[#EDF3EA]">
          <RefreshCw size={18} className={busy ? "animate-spin" : undefined} />
        </button>
      </div>
      {!billed ? <p className="text-sm">Sin cargos registrados para este período.</p> : <>
        <div className="flex flex-wrap items-end justify-between gap-x-2 tabular-nums">
          <div><p className="text-sm text-[#526357]">Cubierto</p>
            <p className="break-words font-display text-2xl font-extrabold">{money(paid)}</p></div>
          {paid === billed ? <strong className="text-sm">Todo cubierto</strong> :
            <div className="ml-auto text-right text-[#8B5019]">
              <span className="text-sm">Faltan </span>
              <strong className="block break-words font-display text-2xl font-extrabold">{money(billed - paid)}</strong>
            </div>}
        </div>
        <div className="my-2 h-2 overflow-hidden rounded-full bg-[#E6EDE4]">
          <div className="h-full rounded-full bg-[#287D48]" style={{ width: (100 * paid / billed) + '%' }} />
        </div>
        <div className="flex justify-between text-sm tabular-nums text-[#526357]">
          <span>{Math.floor(100 * paid / billed)} %</span>
          <span>Total {money(billed)}</span>
        </div>
        <dl className="mt-2 divide-y divide-[#EBEFEA] border-t border-[#EBEFEA] text-sm">
          {[...amounts].sort((a, b) => b[1].billed - a[1].billed).map(([name, line]) =>
            name === labels.get('fine') ? (
              <div key={name}>
                <dt className="sr-only">Multas</dt>
                <dd><details className="py-2 tabular-nums">
                  <summary className="cursor-pointer rounded-lg bg-amber-50 p-2 font-semibold text-amber-900">
                    Multas independientes · {money(line.paid)} de {money(line.billed)}
                  </summary>
                  {[...fines].sort(([a], [b]) => a.localeCompare(b)).map(([month, part]) => (
                    <div key={month} className="flex flex-wrap justify-between gap-2 px-2 pt-2">
                      <strong>{month}</strong><span>Pagado {money(part.paid)}</span>
                      <span>Falta {money(part.billed - part.paid)}</span>
                    </div>
                  ))}
                </details></dd>
              </div>
            ) : <div key={name} className="flex flex-wrap justify-between gap-x-2 py-1.5">
              <dt>{name}</dt>
              <dd className="ml-auto tabular-nums"><strong>{money(line.paid)}</strong> de {money(line.billed)}</dd>
            </div>)}
        </dl>
        {paid > 0 && <p className="mt-1 text-xs leading-5 text-[#526357]">Cuenta lo aplicado, incluso si se pagó en otro mes.</p>}
      </>}
    </section>
  );
}
