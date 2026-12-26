import { CheckCircle2, Flag } from 'lucide-react';
import { money } from '@/lib/business/model';
import { marginLabel } from '@/lib/business/simulation';

// Ganancia, margen frente a la meta y venta/costo, como mobile/src/business/FinancialSummary.tsx.

export function AmountRow({ label, value }: { label: string; value: string }) {
    return <div className="flex flex-wrap justify-between gap-x-3 text-[15px]"><span className="text-[#4B5A50]">{label}</span><span className="font-bold tabular-nums text-[#13251A]">{value}</span></div>;
}

export function FinancialSummary({ sale, cost, goal, packaging }: { sale: number; cost: number; goal: number; packaging?: number }) {
    const profit = sale - cost;
    const margin = (profit * 100) / sale;
    const reached = profit * 100 >= goal * sale;
    return (
        <div className="rounded-[22px] bg-[#F6F5F0] p-4">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-bold text-[#13251A]">{profit < 0 ? 'Pérdida estimada' : profit === 0 ? 'Punto de equilibrio' : 'Ganancia estimada'}</p>
                <p aria-live="polite" className={`font-display text-2xl font-extrabold tabular-nums ${profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{money(Math.abs(profit))}</p>
            </div>
            <div className="relative mt-3 h-3 rounded-full bg-white" aria-hidden="true">
                <span className="grow-in absolute inset-y-0 left-0 rounded-full bg-[#1E4D2B]" style={{ width: `${Math.max(0, Math.min(100, margin))}%` }} />
                {goal > 0 && <span className="absolute -top-1 h-5 w-0.5 rounded bg-[#C9A24A]" style={{ left: `${goal}%` }} />}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[15px]">
                <span className={`font-bold ${profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>Margen {marginLabel(margin, goal)}</span>
                <span className="flex items-center gap-1.5 text-[#4B5A50]">
                    {reached ? <CheckCircle2 className="h-4 w-4 text-[#1E4D2B]" aria-hidden="true" /> : <Flag className="h-4 w-4" aria-hidden="true" />}
                    Meta {goal} %{reached ? ' · alcanzada' : ''}
                </span>
            </div>
            <div className="mt-3 space-y-1.5 border-t border-[#E4E1D6] pt-3">
                <AmountRow label="Venta total" value={money(sale)} />
                <AmountRow label={packaging ? 'Costo total' : 'Costo de producción'} value={money(cost)} />
                {!!packaging && <p className="text-sm text-[#4B5A50]">Producción {money(cost - packaging)} · Empaque {money(packaging)}</p>}
            </div>
        </div>
    );
}
