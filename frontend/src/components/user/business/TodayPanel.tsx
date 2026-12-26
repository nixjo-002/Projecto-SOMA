"use client";

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronRight, ShoppingBag, ArrowRight } from 'lucide-react';
import { SomaMascot } from '@/components/ui/SomaMascot';
import { Eyebrow, Hero, Segmented, Sheet } from '@/components/user/panel/ui';
import { dayPlan, type Moment } from '@/lib/business/dayPlan';
import { deliveryDay } from '@/lib/business/deliveryClock';
import { weekdayLong } from '@/lib/business/format';
import { money, type Workshop } from '@/lib/business/model';
import { overview } from '@/lib/business/navigation';
import { openOrder, type Order } from '@/lib/business/orders';
import { nextWorkChange } from '@/lib/business/workshopSchedule';

// «Hoy» de Mi negocio, igual que la app (mobile/src/business/BusinessHome.tsx y DayAgenda.tsx):
// el encabezado con lo que está en curso y lo que falta cobrar, y la próxima acción del día.

/** La hora que mueve la agenda: se renueva justo cuando cambia algún aviso (inicio, fin o entrega). */
export function useScheduleTime(orders: Order[]) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const wait = Math.max(1000, nextWorkChange(orders, now) - Date.now());
        const timer = setTimeout(() => setNow(Date.now()), wait);
        return () => clearTimeout(timer);
    }, [orders, now]);
    return now;
}

type Index = { customers: Map<string, string> };

function ActionRow({ item, today, index, open }: { item: Moment; today: string; index: Index; open: (order: Order) => void }) {
    const { order, at, label, urgent, kind } = item;
    const delivery = kind === 'delivery';
    const group = delivery && !!order.cart;
    const name = index.customers.get(order.customer) ?? 'Pedido';
    const description = group ? `${item.lines} ${item.lines === 1 ? 'producto' : 'productos'}` : `${order.quantity} × ${order.product}`;
    const detail = delivery
        ? item.balance > 0 ? `Por cobrar ${money(item.balance)}` : 'Pagado'
        : `Entrega ${deliveryDay(order.delivery.slice(0, 10), today).toLowerCase()} · ${order.delivery.slice(11)}`;
    return (
        <button type="button" onClick={() => open(order)} className="press block w-full py-3.5 text-left">
            <span className="flex flex-wrap items-center justify-between gap-x-2">
                <span className={`text-[15px] font-bold ${urgent ? 'text-[#B42318]' : 'text-[#1E4D2B]'}`}>{label}</span>
                <span className={`text-[15px] font-bold tabular-nums ${urgent ? 'text-[#B42318]' : 'text-[#13251A]'}`}>
                    {at.startsWith(today) ? '' : `${deliveryDay(at.slice(0, 10), today)} · `}{at.slice(11)}
                </span>
            </span>
            <span className="mt-2 flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F5ECD3] font-display text-lg font-extrabold text-[#1E4D2B]" aria-hidden="true">
                    {group ? <ShoppingBag className="h-6 w-6" /> : order.product.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-[#13251A]">{delivery ? name : description}</span>
                    <span className="block text-[15px] text-[#4B5A50]">{delivery ? description : name}</span>
                    <span className="block text-sm text-[#4B5A50]">{detail}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
            </span>
        </button>
    );
}

function DayDetails({ plan, index, open, close }: { plan: ReturnType<typeof dayPlan>; index: Index; open: (order: Order) => void; close: () => void }) {
    const [day, setDay] = useState<'today' | 'tomorrow'>(!plan.todayRows.length && plan.tomorrowRows.length ? 'tomorrow' : 'today');
    const [limit, setLimit] = useState(8);
    const date = plan[day];
    const rows = day === 'today' ? plan.todayRows : plan.tomorrowRows;
    const deliveries = rows.filter((item) => item.kind === 'delivery');
    const balance = deliveries.reduce((sum, item) => sum + item.balance, 0);
    const work = rows.length - deliveries.length;
    const carry = rows.some((row) => row.at.slice(0, 10) < date);
    return (
        <Sheet title="Agenda" onClose={close}>
            <Segmented label="Día" value={day} onChange={(value) => { setDay(value); setLimit(8); }} options={[{ value: 'today', label: 'Hoy' }, { value: 'tomorrow', label: 'Mañana' }]} />
            <div className="mt-4 space-y-1">
                <h3 className="font-display text-xl font-extrabold text-[#13251A]">{weekdayLong(date)}</h3>
                {rows.length ? (
                    <>
                        <p className="text-[15px] text-[#4B5A50]">{work} {work === 1 ? 'preparación' : 'preparaciones'} · {deliveries.length} {deliveries.length === 1 ? 'entrega' : 'entregas'}</p>
                        {!!deliveries.length && <p className="text-[15px] font-bold text-[#1E4D2B]">{balance ? `${money(balance)} por cobrar en estas entregas` : 'Todas las entregas están pagadas'}</p>}
                        {carry && <p className="text-sm text-[#4B5A50]">Incluye pendientes de días anteriores.</p>}
                    </>
                ) : <p className="text-[15px] text-[#4B5A50]">Sin preparaciones ni entregas pendientes.</p>}
            </div>
            <div className="mt-2">
                {rows.slice(0, limit).map((item) => (
                    <div key={item.kind + item.order.quote} className="border-t border-[#E4E1D6]">
                        <ActionRow item={item} today={plan.today} index={index} open={(order) => { close(); open(order); }} />
                    </div>
                ))}
                {rows.length > limit && (
                    <button type="button" onClick={() => setLimit(limit + 8)} className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">Ver más</button>
                )}
            </div>
        </Sheet>
    );
}

export function TodayPanel({ data, open, showOrders }: { data: Workshop; open: (order: Order) => void; showOrders: (filter: 'open' | 'due') => void }) {
    const { count, due, setup } = useMemo(() => overview(data), [data]);
    const lines = useMemo(() => data.orders.filter(openOrder), [data.orders]);
    const now = useScheduleTime(lines);
    const plan = useMemo(() => dayPlan(lines, now), [lines, now]);
    const index = useMemo<Index>(() => ({ customers: new Map(data.customers.map((c) => [c.id, c.name])) }), [data.customers]);
    const [expanded, setExpanded] = useState(false);
    const upcoming = plan.todayRows.length + plan.tomorrowRows.length > 0;

    return (
        <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_1px_0_rgba(19,37,26,0.06),0_8px_20px_-12px_rgba(19,37,26,0.25)]">
            <Hero className={plan.first ? '!rounded-b-none' : ''}>
                <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#E9D9AE]">{setup ? 'Primeros pasos' : weekdayLong(plan.today)}</p>
                        <h1 className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-tight text-white">{data.shop.name}</h1>
                    </div>
                    <SomaMascot pose={setup ? 'notebook' : 'calendar'} size={68} />
                </div>
                {setup ? (
                    <div className="mt-4">
                        <p className="text-[15px] text-[#F6F5F0]">Paso {setup.step} de {setup.total} · {setup.title}</p>
                        <div className="mt-2 flex gap-1.5" aria-hidden="true">
                            {Array.from({ length: setup.total }, (_, i) => (
                                <span key={i} className={`h-[5px] flex-1 rounded-full ${i < setup.step ? 'bg-[#E9D9AE]' : 'bg-[#163A20]'}`} />
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/20 pt-3">
                        <button type="button" onClick={() => showOrders('open')} className="press min-h-[50px] flex-1 text-left">
                            <span className="block text-[15px] text-[#F6F5F0]">En curso</span>
                            <span className="flex items-center gap-1 font-display text-2xl font-extrabold text-white">{count}<ChevronRight className="h-4 w-4 text-[#E9D9AE]" aria-hidden="true" /></span>
                        </button>
                        <span className="w-px bg-white/20" aria-hidden="true" />
                        <button type="button" onClick={() => showOrders('due')} className="press min-h-[50px] flex-[1.45] text-left">
                            <span className="block text-[15px] text-[#F6F5F0]">Por cobrar</span>
                            <span className="flex items-center gap-1 font-display text-2xl font-extrabold text-white">{money(due)}<ChevronRight className="h-4 w-4 text-[#E9D9AE]" aria-hidden="true" /></span>
                        </button>
                    </div>
                )}
            </Hero>
            {plan.first && (
                <div className="px-4 sm:px-6">
                    <ActionRow item={plan.first} today={plan.today} index={index} open={open} />
                    <button
                        type="button"
                        onClick={upcoming ? () => setExpanded(true) : () => showOrders('open')}
                        className="press flex min-h-12 w-full items-center gap-2 border-t border-[#E4E1D6] text-left text-[15px] font-bold text-[#1E4D2B]"
                    >
                        <CalendarDays className="h-5 w-5" aria-hidden="true" />
                        <span className="flex-1">{upcoming ? 'Ver agenda' : 'Ver próximos pedidos'}</span>
                        <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                </div>
            )}
            {expanded && <DayDetails plan={plan} index={index} open={open} close={() => setExpanded(false)} />}
            {setup && (
                <div className="p-4 sm:px-6">
                    <Eyebrow>Siguiente paso</Eyebrow>
                    <p className="mt-1 text-[15px] text-[#13251A]">{setup.title}. Los insumos, las recetas, los productos y las cotizaciones se crean por ahora en la app SOMA; aquí ves tus pedidos.</p>
                </div>
            )}
        </div>
    );
}
