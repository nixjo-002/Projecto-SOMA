import { RefreshCw } from 'lucide-react';
import { toCents } from '@/utils/money';

export type CoverageRow = { period: string; type: string; billed: string; paid: string };

const labels = new Map([
  ['fee', 'Cuotas'], ['Cuota', 'Cuotas'], ['adminFee', 'Gestión'], ['admin_fee', 'Gestión'],
  ['agasajo', 'Agasajo'], ['Agasajo', 'Agasajo'], ['loan_payment', 'Cuotas de préstamo'],
  ['loan_capital', 'Capital de préstamos'], ['loan_interest', 'Intereses'],
  ['fine', 'Multas'], ['extra_activity', 'Actividades'],
]);

export function ChargeCoverage({ rows, period, label, fmt, refresh }: {
  rows: CoverageRow[];
  period: string;
  label: string;
  fmt: (value: number) => string;
  refresh: () => void;
}) {
  const amounts = new Map<string, { billed: number; paid: number }>();
  let billed = 0;
  let paid = 0;
  for (const row of rows) {
    if (row.period !== period && !row.period.startsWith(period + '-')) continue;
    const name = labels.get(row.type) ?? 'Otros cargos';
    const line = amounts.get(name) ?? { billed: 0, paid: 0 };
    const due = toCents(row.billed);
    const covered = toCents(row.paid);
    if (!due && !covered) continue;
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
        <button type="button" aria-label="Actualizar reportes" onClick={refresh} className="grid size-11 shrink-0 place-items-center rounded-full active:bg-[#EDF3EA]">
          <RefreshCw size={18} />
        </button>
      </div>
      {!billed ? <p className="text-sm">Sin cargos registrados para este período.</p> : <>
        <p className="break-words font-display text-3xl font-extrabold tabular-nums">{money(paid)} <span className="text-base">cubiertos</span></p>
        <div className="my-2 h-2 overflow-hidden rounded-full bg-[#E6EDE4]">
          <div className="h-full rounded-full bg-[#287D48]" style={{ width: (100 * paid / billed) + '%' }} />
        </div>
        <div className="flex flex-wrap justify-between gap-x-2 text-sm tabular-nums">
          <span>Total {money(billed)}</span>
          <strong>{paid === billed ? 'Todo cubierto' : 'Faltan ' + money(billed - paid)}</strong>
        </div>
        <dl className="mt-3 divide-y divide-[#EBEFEA] border-t border-[#EBEFEA] text-sm">
          {[...amounts].sort((a, b) => b[1].billed - a[1].billed).map(([name, line]) =>
            <div key={name} className="flex flex-wrap justify-between gap-x-2 py-2">
              <dt>{name}</dt>
              <dd className="ml-auto tabular-nums"><strong>{money(line.paid)}</strong> de {money(line.billed)}</dd>
            </div>)}
        </dl>
        <p className="mt-1 text-sm leading-5 text-[#526357]">Incluye anticipos y abonos aplicados a estos cargos, aunque se recibieran en otro mes.</p>
      </>}
    </section>
  );
}
