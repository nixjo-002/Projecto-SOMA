"use client";

import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { ActionButton } from '@/components/ui/BrandForm';
import { Card, Eyebrow, Segmented } from '@/components/user/panel/ui';
import { deliveryDay } from '@/lib/business/deliveryClock';
import { todayEcuador, weekdayLong } from '@/lib/business/format';
import { money, type Workshop } from '@/lib/business/model';
import { balances } from '@/lib/business/navigation';
import { collectionDay, due, labels, openOrder, paid, paymentLabel, when, type Order } from '@/lib/business/orders';
import { saleRows, saleTotals } from '@/lib/business/sales';
import { productionDays, workStatus } from '@/lib/business/workshopSchedule';
import { useScheduleTime } from './TodayPanel';

// «Pedidos» de Mi negocio, igual que la app (mobile/src/business/Agenda.tsx): Entregas, Taller,
// Saldos e Historial, con las mismas cuentas (navigation.balances, sales.saleRows).

type Filter = 'open' | 'work' | 'due' | 'history';

function Stage({ order, title }: { order: Order; title: string }) {
    const tone = order.status === 'ready' ? 'bg-[#E4F2E6]' : openOrder(order) ? 'bg-[#F5ECD3]' : 'bg-[#F6F5F0]';
    return <span className={`inline-block rounded-xl px-2.5 py-1.5 text-sm font-bold text-[#1E4D2B] ${tone}`}>{title}</span>;
}

/** «Pago acordado» de un saldo (paymentLabel de la app), en rojo desde el día del cobro. */
function PaymentDue({ day, data }: { day?: string | null; data: Workshop }) {
    if (!day) return null;
    const today = data.cash?.today ?? todayEcuador();
    return <p className={`text-[15px] font-bold ${day <= today ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{paymentLabel(day, today)}</p>;
}

export function OrderCard({ order, data, open }: { order: Order; data: Workshop; open: (order: Order) => void }) {
    const customer = data.customers.find((c) => c.id === order.customer)?.name;
    if (order.cart) {
        const lines = data.orders.filter((line) => line.cart === order.cart);
        const totals = saleTotals(lines);
        const state = lines.every((line) => line.status === order.status) ? labels[order.status] : 'En curso';
        return (
            <Card className="space-y-1.5">
                <Stage order={order} title={`Venta · ${state}`} />
                <p className="font-display text-lg font-extrabold text-[#13251A]">{customer}</p>
                <p className="text-[15px] font-bold text-[#13251A]">{lines.length} productos · {money(totals.net)}</p>
                <p className="text-[15px] text-[#4B5A50]">Entrega {when(order.delivery)}</p>
                {!totals.cancelled && <p className="text-[15px] font-bold text-[#13251A]">Recibido {money(totals.received)} · Falta {money(totals.due)}</p>}
                {totals.due > 0 && <PaymentDue day={order.paymentDue} data={data} />}
                <button type="button" onClick={() => open(order)} className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">Ver venta completa</button>
            </Card>
        );
    }
    return (
        <Card className="space-y-1.5">
            <div className="flex items-center gap-3">
                <div className="flex-1"><Stage order={order} title={labels[order.status]} /></div>
                <span className="text-[15px] font-bold tabular-nums text-[#13251A]">{money(order.sale)}</span>
            </div>
            <p className="font-display text-lg font-extrabold text-[#13251A]">{customer}</p>
            <p className="text-[15px] font-bold text-[#13251A]">{order.quantity} × {order.product}</p>
            {openOrder(order) && order.status !== 'ready' && <p className="text-[15px] text-[#4B5A50]">Inicio {when(order.starts)}</p>}
            <p className="text-[15px] text-[#4B5A50]">Entrega {when(order.delivery)}</p>
            {order.status !== 'cancelled' && (
                <p className="text-[15px] font-bold text-[#13251A]">{due(order) ? `Recibido ${money(paid(order))} · Falta ${money(due(order))}` : 'Pagado'}</p>
            )}
            {due(order) > 0 && <PaymentDue day={order.paymentDue} data={data} />}
            <button type="button" onClick={() => open(order)} className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">Ver pedido</button>
        </Card>
    );
}

/** Taller: cada día con lo que hay que preparar, en orden de inicio (productionDays de la app). */
function Workshop({ data, open }: { data: Workshop; open: (order: Order) => void }) {
    const days = useMemo(() => productionDays(data.orders), [data.orders]);
    const customers = useMemo(() => new Map(data.customers.map((c) => [c.id, c.name])), [data.customers]);
    const now = useScheduleTime(data.orders);
    const today = todayEcuador(new Date(now));
    if (!days.length) return <p className="text-[15px] text-[#4B5A50]">No hay preparaciones pendientes.</p>;
    return (
        <div className="space-y-3">
            {days.map((day) => (
                <Card key={day.day} className="!p-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pt-4 sm:px-6">
                        <h3 className="font-display text-lg font-extrabold text-[#13251A]">{weekdayLong(day.day)}</h3>
                        <p className="text-sm text-[#4B5A50]">{Math.round(day.minutes)} min de trabajo</p>
                    </div>
                    <ul className="mt-1">
                        {day.lines.map((order) => {
                            const state = workStatus(order, now);
                            return (
                                <li key={order.quote} className="border-t border-[#E4E1D6] first:border-t-0">
                                    <button type="button" onClick={() => open(order)} className="press flex w-full items-center gap-3 px-4 py-3 text-left sm:px-6">
                                        <span className="w-[4.5rem] shrink-0 text-[15px] font-bold tabular-nums text-[#13251A]">{order.starts.slice(11)}<span className="block text-sm font-normal text-[#4B5A50]">a {order.finishes.slice(11)}</span></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[15px] font-bold text-[#13251A]">{order.quantity} × {order.product}</span>
                                            <span className="block text-sm text-[#4B5A50]">{customers.get(order.customer)} · Entrega {deliveryDay(order.delivery.slice(0, 10), today).toLowerCase()} · {order.delivery.slice(11)}</span>
                                        </span>
                                        <span className={`shrink-0 text-sm font-bold ${state.urgent ? 'text-[#B42318]' : 'text-[#1E4D2B]'}`}>{state.label}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            ))}
        </div>
    );
}

export function OrdersPanel({ data, open, start, initialFilter = 'open' }: { data: Workshop; open: (order: Order) => void; start: () => void; initialFilter?: Filter }) {
    const [filter, select] = useState<Filter>(initialFilter);
    const [limit, more] = useState(8);
    const today = data.cash?.today ?? todayEcuador();
    // Como la app: Saldos ordena y agrupa por el día de cobro previsto (fecha acordada o, sin ella,
    // la entrega); las demás vistas, por el día de entrega.
    const groupDay = (o: Order) => (filter === 'due' ? collectionDay(o, today) : o.delivery.slice(0, 10));
    const orders = useMemo(() => {
        if (filter === 'work') return [];
        const rows = saleRows(data.orders.filter((o) => (filter === 'open' ? openOrder(o) : filter === 'due' ? due(o) > 0 : !openOrder(o))));
        if (filter === 'due') rows.sort((a, b) => collectionDay(a, today).localeCompare(collectionDay(b, today)));
        if (filter === 'open') rows.sort((a, b) => a.delivery.localeCompare(b.delivery));
        if (filter === 'history') rows.reverse();
        return rows;
    }, [data.orders, filter, today]);
    const shown = orders.slice(0, limit);
    const days = shown.reduce<{ day: string; rows: Order[] }[]>((list, order) => {
        const day = groupDay(order);
        const last = list[list.length - 1];
        if (last?.day === day) last.rows.push(order);
        else list.push({ day, rows: [order] });
        return list;
    }, []);
    const { due: pending, delivered } = balances(data.orders);
    const jobs = useMemo(() => productionDays(data.orders).flatMap((day) => day.lines), [data.orders]);
    const started = jobs.filter((o) => o.status === 'preparing').length;
    const inProgress = saleRows(data.orders.filter(openOrder)).length;

    return (
        <section aria-labelledby="business-orders" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 id="business-orders" className="font-display text-xl font-extrabold text-[#13251A]">Pedidos</h2>
                {filter === 'work' ? (
                    <p className="text-[15px] font-bold text-[#13251A]">{jobs.length - started} por iniciar · {started} en preparación</p>
                ) : filter !== 'due' && (
                    <p className="text-[15px] font-bold text-[#13251A]">{inProgress} en curso · {money(pending)} por cobrar</p>
                )}
            </div>
            <ActionButton label="Nuevo pedido" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={start} className="w-full" />
            <Segmented
                label="Pedidos"
                value={filter}
                onChange={(value) => { select(value); more(8); }}
                options={[{ value: 'open', label: 'Entregas' }, { value: 'work', label: 'Taller' }, { value: 'due', label: 'Saldos' }, { value: 'history', label: 'Historial' }]}
            />
            {filter === 'due' && (
                <Card className="space-y-1.5">
                    <Eyebrow>Por cobrar</Eyebrow>
                    <p className="font-display text-3xl font-extrabold text-[#13251A]">{money(pending)}</p>
                    <p className="flex justify-between text-[15px] text-[#4B5A50]"><span>Pedidos entregados</span><span className="font-bold tabular-nums text-[#13251A]">{money(delivered)}</span></p>
                    <p className="flex justify-between text-[15px] text-[#4B5A50]"><span>Pedidos en curso</span><span className="font-bold tabular-nums text-[#13251A]">{money(pending - delivered)}</span></p>
                </Card>
            )}
            {filter === 'work' ? <Workshop data={data} open={open} /> : !orders.length ? (
                <p className="text-[15px] text-[#4B5A50]">{data.orders.length ? 'No hay pedidos en esta sección.' : 'Aún no tienes pedidos. Crea uno con «Nuevo pedido» desde un producto o una cotización.'}</p>
            ) : (
                <div className="space-y-4">
                    {days.map(({ day, rows }) => (
                        <div key={day} className="space-y-2">
                            <Eyebrow>{filter === 'due' ? 'Cobro previsto' : 'Entrega'} · {day.split('-').reverse().join('/')}</Eyebrow>
                            <div className="grid gap-3 xl:grid-cols-2">
                                {rows.map((order) => <OrderCard key={order.cart ?? order.quote} order={order} data={data} open={open} />)}
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {filter !== 'work' && orders.length > limit && (
                <button type="button" onClick={() => more(limit + 8)} className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">Ver más · {limit} de {orders.length}</button>
            )}
        </section>
    );
}
