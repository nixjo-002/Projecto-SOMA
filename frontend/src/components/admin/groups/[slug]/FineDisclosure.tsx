import { ChevronDown, Receipt } from 'lucide-react';
import { mobileDollars as money } from '@/lib/mobileDollars';
import type { FineDetail } from '@/lib/fineDetail';

export default function FineDisclosure({ items = [] }: { items?: FineDetail[] }) {
  if (!items.length) return null;
  const paid = items.reduce((sum, item) => sum + item.paid, 0);
  const pending = items.reduce((sum, item) => sum + item.pending, 0);
  return (
    <details className="group/fine mt-2 text-sm tabular-nums" onClick={event => event.stopPropagation()}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 font-semibold text-amber-900">
        <Receipt size={16} className="shrink-0" />
        <span className="flex flex-1 flex-wrap justify-between gap-x-3">
          <span>{pending ? 'Multa pendiente' : 'Multa pagada'} {money(pending || paid)}</span>
          {paid > 0 && pending > 0 && <span>Pagado {money(paid)}</span>}
        </span>
        <ChevronDown size={16} className="shrink-0 group-open/fine:rotate-180" />
      </summary>
      <div className="divide-y divide-slate-100 px-2 text-left text-slate-700">
        {items.map(item => (
          <div key={item.id} className="space-y-1.5 py-3">
            <strong>{item.label} · {item.period}</strong>
            <p className="text-xs">{item.registered ? 'Importe registrado, sin recargos diarios' :
              'Vencimiento ' + item.due.split('-').reverse().join('/') +
              (item.pending && item.days ? ' · ' + item.days + (item.days === 1 ? ' día de atraso' : ' días de atraso') : '')}</p>
            {item.steps.map(step => (
              <div key={step.label} className="flex items-center justify-between gap-2">
                <span>{step.label}<small className="block">{step.formula}</small></span>
                <span>{money(step.amount)}</span>
              </div>
            ))}
            {item.paid > 0 && <div className="flex justify-between text-emerald-800">Multa pagada<strong>{money(item.paid)}</strong></div>}
            {item.pending > 0 && <div className="flex justify-between text-amber-900">Por pagar<strong>{money(item.pending)}</strong></div>}
          </div>
        ))}
      </div>
    </details>
  );
}
