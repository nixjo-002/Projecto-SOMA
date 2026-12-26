"use client";

import { useMemo, useState } from 'react';
import { ActionButton, BrandField, fieldClass } from '@/components/ui/BrandForm';
import { Card, Eyebrow, Sheet } from '@/components/user/panel/ui';
import { weekdayLong } from '@/lib/business/format';
import { supplyAlerts } from '@/lib/business/insights';
import { money, unitPrice, type Offer, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { changeLabel } from '@/lib/business/offerHistory';
import { priceIndex, purchaseOptions, review } from '@/lib/business/planning';
import { pending } from '@/lib/business/supplyOrders';
import { BuySheet } from './InventoryPanel';
import { SupplyForm } from './SuppliersPanel';
import { ItemInitial } from './ItemInitial';
import { SearchField } from './SuppliesPanel';

// Compras del día, con las reglas de la app (mobile/src/business/Purchases.tsx; planning.ts copiado):
// lo que falta para los pedidos confirmados antes de producir, comparado entre proveedores.
// Registrar la compra crea el lote; un sustituto se compra solo si el socio confirma que es equivalente.

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Line = ReturnType<typeof purchaseOptions>;
type Buy = { offer: Offer; packs: number; cents: number; replace?: Offer };
export type PurchaseGoTo = 'orders' | 'suppliers' | 'supplies';

/** Lo que se compra para un día: total estimado y cuántos insumos. */
export function purchaseDays(data: Workshop) {
    const alerts = supplyAlerts(data);
    const index = priceIndex(data.offers);
    const dates = [...new Set(alerts.map((a) => a.date))];
    return dates.map((date) => {
        const lines = alerts.filter((a) => a.date === date).map((a) => purchaseOptions(index, a));
        return { date, count: lines.length, total: lines.reduce((n, l) => n + l.estimate, 0) };
    });
}

function SupplyLine({ line, waiting, order, buy }: { line: Line; waiting: number; order: () => void; buy: (option?: Line['planned']) => void }) {
    const [expanded, toggle] = useState(false);
    const { planned, choices, unit } = line;
    const saving = planned ? planned.total - choices[0].total : 0;
    return (
        <li className="space-y-3 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
            <div className="flex items-center gap-3">
                <ItemInitial name={line.name} prepared={false} />
                <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-extrabold text-[#13251A]">{line.name}</p>
                    <p className="text-[15px] text-[#4B5A50]">Faltan {line.shortage} {unit} de {line.gross} {unit}</p>
                </div>
            </div>
            <div className="space-y-0.5 border-t border-[#E4E1D6] pt-3">
                <p className="text-[15px] font-bold text-[#13251A]">{line.supplier} · {line.packs} × {line.size} {unit}</p>
                {planned && <p className="text-[15px] text-[#4B5A50]">{money(planned.cents)} por paquete · {unitPrice(planned)}</p>}
                {!!planned?.previous && <p className="text-sm text-[#4B5A50]">{changeLabel(planned.cents, planned.previous.cents)} desde {money(planned.previous.cents)}</p>}
            </div>
            {waiting ? <ActionButton label={`Recibir orden #${waiting}`} onClick={order} className="w-full" />
                : planned ? <ActionButton label={`Registrar compra · ${money(line.estimate)}`} onClick={() => buy()} className="w-full" />
                    : <p className="text-[15px] text-[#4B5A50]">Sin precio vigente. Revisa las ofertas en Insumos.</p>}
            {!waiting && <ActionButton label="Crear orden de compra" variant="text" onClick={order} className="w-full rounded-2xl bg-[#F6F5F0]" />}
            {saving > 0 && <p className="text-[15px] font-bold text-[#1E4D2B]">Con {choices[0].supplier} pagarías {money(saving)} menos por esta cantidad.</p>}
            {choices.length > 1 && (
                <>
                    <ActionButton label={expanded ? 'Ocultar comparación' : `Comparar ${choices.length} opciones`} variant="text" aria-expanded={expanded} onClick={() => toggle(!expanded)} className="w-full" />
                    {expanded && (
                        <div className="space-y-2">
                            <p className="text-sm text-[#4B5A50]">Verifica la equivalencia antes de sustituir. El costo real se registra en el lote y se conserva la cotización.</p>
                            <ul className="divide-y divide-[#E4E1D6]">
                                {choices.map((o) => (
                                    <li key={o.id} className="space-y-1 py-3">
                                        <p className="flex flex-wrap justify-between gap-x-3 text-[15px] font-bold text-[#13251A]"><span>{o.supplier}{o === planned ? ' · Pedido' : ''}</span><span className="tabular-nums">{money(o.total)}</span></p>
                                        <p className="text-[15px] text-[#4B5A50]">{o.packs} × {o.size} {unit} · {unitPrice(o)}</p>
                                        <p className="text-sm text-[#4B5A50]">{o.surplus ? `Excedente de ${o.surplus} ${unit}` : 'Cantidad exacta'} · {o.created_at.slice(0, 10).split('-').reverse().join('/')}</p>
                                        {!!o.previous && <p className="text-sm text-[#4B5A50]">{changeLabel(o.cents, o.previous.cents)} desde {money(o.previous.cents)} por paquete</p>}
                                        {!waiting && o !== planned && <ActionButton label="Usar como sustituto" variant="text" onClick={() => buy(o)} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </>
            )}
        </li>
    );
}

export function PurchasesSheet({ data, refresh, close, go }: Props & { close: () => void; go: (to: PurchaseGoTo) => void }) {
    const alerts = useMemo(() => supplyAlerts(data), [data]);
    const dates = useMemo(() => [...new Set(alerts.map((a) => a.date))], [alerts]);
    const [selected, pick] = useState<string>();
    const date = selected && dates.includes(selected) ? selected : dates[0];
    const index = useMemo(() => priceIndex(data.offers), [data.offers]);
    const lines = useMemo(() => alerts.filter((a) => a.date === date).map((a) => purchaseOptions(index, a)), [alerts, index, date]);
    const active = useMemo(() => new Map(data.stock.supplies?.filter(pending).map((o) => [o.offer, o.number])), [data]);
    const risks = useMemo(() => review(data, 0).lines.filter((l) => l.cost > l.original), [data]);
    const [buy, setBuy] = useState<Buy>();
    const [ordering, setOrdering] = useState<Line>();
    const [query, setQuery] = useState('');
    const total = lines.reduce((n, l) => n + l.estimate, 0);
    // La compra y la orden se abren en lugar de esta hoja y al cerrarse vuelven al mismo día.
    if (buy) return <BuySheet data={data} refresh={refresh} buy={buy} close={() => setBuy(undefined)} />;
    if (ordering && date) return <SupplyForm data={data} refresh={refresh} initial={{ offer: ordering.id, packs: ordering.packs, expected: date }} close={() => setOrdering(undefined)} />;
    const q = normalize(query.trim());
    const shown = lines.filter((l) => !q || normalize(`${l.name} ${l.supplier}`).includes(q));
    const offer = (id: string) => data.offers.find((o) => o.id === id);
    return (
        <Sheet title="Compras del día" onClose={close}>
            <div className="space-y-4">
                {date ? (
                    <>
                        <div className="space-y-1">
                            {dates.length > 1 ? (
                                <BrandField label="Día de compra" htmlFor="purchase-day">
                                    <select id="purchase-day" className={fieldClass} value={date} onChange={(e) => pick(e.target.value)}>
                                        {dates.map((d) => <option key={d} value={d}>{weekdayLong(d)} · {d.slice(0, 4)}</option>)}
                                    </select>
                                </BrandField>
                            ) : <Eyebrow>{weekdayLong(date)}</Eyebrow>}
                            <p className="font-display text-4xl font-extrabold tabular-nums text-[#1E4D2B]">{money(total)}</p>
                            <p className="text-[15px] text-[#4B5A50]">Compra estimada · {lines.length === 1 ? '1 insumo' : `${lines.length} insumos`}</p>
                            {dates[0] !== date && <p className="text-sm text-[#4B5A50]">Esta cantidad supone que ya hiciste las compras de días anteriores.</p>}
                        </div>
                        {lines.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar insumo o proveedor" />}
                        <ul key={date} className="space-y-3">
                            {shown.map((line) => (
                                <SupplyLine key={line.id} line={line} waiting={active.get(line.id) ?? 0}
                                    order={() => (active.has(line.id) ? go('orders') : setOrdering(line))}
                                    buy={(option) => {
                                        // Si la presentación del pedido ya no está entre las ofertas, se usa la planeada.
                                        const target = offer(line.id) ?? (line.planned && offer(line.planned.id));
                                        if (option) {
                                            const chosen = offer(option.id);
                                            if (chosen) setBuy({ offer: chosen, packs: option.packs, cents: option.cents, replace: target });
                                        } else if (target) setBuy({ offer: target, packs: line.packs, cents: line.estimate / line.packs });
                                    }} />
                            ))}
                        </ul>
                    </>
                ) : (
                    <Card className="space-y-1">
                        <p className="font-display text-lg font-extrabold text-[#13251A]">Sin compras pendientes</p>
                        <p className="text-[15px] text-[#4B5A50]">Aquí verás lo que falta para los pedidos confirmados antes de empezar a producir.</p>
                    </Card>
                )}
                {!!risks.length && (
                    <Card className="space-y-2">
                        <Eyebrow>Margen en riesgo · Catálogo</Eyebrow>
                        <p className="text-[15px] text-[#4B5A50]">Con los últimos precios de reposición ganarías menos al mantener el precio de venta.</p>
                        <ul className="divide-y divide-[#E4E1D6]">
                            {risks.map((l) => (
                                <li key={l.id} className="py-2">
                                    <p className="text-[15px] font-bold text-[#13251A]">{l.product.name} · {money(l.cost - l.original)} menos</p>
                                    <p className="text-sm text-[#4B5A50]">Resultado por {l.quantity} {l.quantity === 1 ? 'unidad' : 'unidades'} · {money(l.profit)}</p>
                                </li>
                            ))}
                        </ul>
                        <p className="text-sm text-[#4B5A50]">Puedes cambiar el precio de venta en Productos y cotizaciones.</p>
                    </Card>
                )}
                <div className="flex flex-wrap gap-2 [&>*]:min-w-[12rem] [&>*]:flex-1">
                    <ActionButton label="Actualizar precios de insumos" variant="text" onClick={() => go('supplies')} className="rounded-2xl bg-[#F6F5F0]" />
                    <ActionButton label="Proveedores y solicitudes" variant="text" onClick={() => go('suppliers')} className="rounded-2xl bg-[#F6F5F0]" />
                </div>
            </div>
        </Sheet>
    );
}
