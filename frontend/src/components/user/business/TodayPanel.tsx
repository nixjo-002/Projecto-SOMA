"use client";

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calculator, CalendarDays, CheckCircle2, ChefHat, ChevronDown, ChevronRight, Circle, CircleDot, Clock, HandCoins, Layers, Lightbulb, PackagePlus, PlusCircle, Receipt, ShoppingBag, ShoppingBasket, ShoppingCart, Tag } from 'lucide-react';
import { SomaMascot } from '@/components/ui/SomaMascot';
import { ActionButton } from '@/components/ui/BrandForm';
import { Segmented, Sheet } from '@/components/user/panel/ui';
import { dailyBrief } from '@/lib/business/dailyBrief';
import { dayPlan, dayWork, type Moment } from '@/lib/business/dayPlan';
import { deliveryDay } from '@/lib/business/deliveryClock';
import { weekdayLong } from '@/lib/business/format';
import { orderEntry } from '@/lib/business/guidance';
import { shoppingList } from '@/lib/business/inventory';
import { money, type Workshop } from '@/lib/business/model';
import { overview } from '@/lib/business/navigation';
import { openOrder, type Order } from '@/lib/business/orders';
import { palette } from '@/lib/business/panelIdentity';
import type { ShoppingDay } from '@/lib/business/shoppingDays';
import { nextWorkChange } from '@/lib/business/workshopSchedule';

// «Hoy» de Mi negocio, igual que la app (mobile/src/business/BusinessHome.tsx, DayAgenda.tsx y DailyActions.tsx;
// lib/business/dailyBrief.ts y shoppingDays.ts copiados tal cual): entregas y cobros de hoy, la próxima
// acción, los primeros pasos y los avisos del día (vencimientos, compras y tandas posibles).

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
                <span className={`text-[15px] font-bold ${urgent ? 'text-[#B42318]' : 'text-[#1E4D2B]'}`}>{delivery && item.unfinished && !urgent ? 'Entrega prevista' : label}</span>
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
                    {delivery && item.unfinished > 0 && <span className="block text-[15px] font-bold text-[#1E4D2B]">{group ? `${item.unfinished} sin terminar` : order.status === 'preparing' ? 'En preparación' : 'Falta preparar'}</span>}
                    <span className="block text-sm text-[#4B5A50]">{detail}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
            </span>
        </button>
    );
}

type Brief = ReturnType<typeof dailyBrief>;
type Alert = Brief['alerts'][number];
/** A dónde lleva cada aviso o acción del día. La web abre la tarjeta que tiene esa tarea. */
export type DayTarget = 'open' | 'due' | 'purchases' | 'inventory';
const ALERT_ICONS = { 'time-outline': Clock, 'basket-outline': ShoppingBasket, 'layers-outline': Layers } as const;
const alertTarget = (page: string): DayTarget => (page === 'stock/expiry' ? 'inventory' : page === 'order/work' ? 'open' : 'purchases');

/** Fila con icono, título y explicación (PurchaseRow de la app). */
function TaskRow({ Icon, title, hint, onClick, tone = 'text-[#1E4D2B]' }: { Icon: typeof Clock; title: string; hint: string; onClick: () => void; tone?: string }) {
    return (
        <button type="button" onClick={onClick} className="press flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F5F0] ${tone}`}><Icon className="h-[22px] w-[22px]" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold text-[#13251A]">{title}</span>
                <span className="block text-sm text-[#4B5A50]">{hint}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5A50]" aria-hidden="true" />
        </button>
    );
}

const AlertRow = ({ alert, go }: { alert: Alert; go: (target: DayTarget) => void }) => (
    <TaskRow Icon={ALERT_ICONS[alert.icon]} title={alert.title} hint={alert.hint} onClick={() => go(alertTarget(alert.page))} />
);

/** Lo que falta comprar o recibir para las preparaciones de ese día (Shopping de la app). */
function Shopping({ list, go }: { list: ShoppingDay; go: (target: DayTarget) => void }) {
    const [expanded, toggle] = useState(false);
    const [feedback, setFeedback] = useState('');
    const buying = list.buy.length > 0;
    const covered = !buying && !list.waiting.length;
    async function copy() {
        try {
            await navigator.clipboard.writeText(shoppingList(list));
            setFeedback('Lista copiada por proveedor');
        } catch {
            setFeedback('No se pudo copiar la lista');
        }
    }
    return (
        <div className="space-y-2">
            <button type="button" aria-expanded={expanded} onClick={() => { setFeedback(''); toggle(!expanded); }} className="press flex min-h-12 w-full items-center gap-3 rounded-2xl bg-[#F6F5F0] px-4 text-left">
                {covered ? <CheckCircle2 className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" /> : <ShoppingCart className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />}
                <span className="flex-1 text-[15px] font-bold text-[#13251A]">{covered ? 'Insumos previstos' : buying ? 'Por comprar' : 'Por recibir'}</span>
                {buying && <span className="text-[15px] font-bold tabular-nums text-[#13251A]">{money(list.total)}</span>}
                <ChevronDown className={`h-[18px] w-[18px] shrink-0 text-[#1E4D2B] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {expanded && (
                <div className="space-y-2">
                    <p className="text-sm text-[#4B5A50]">Para {list.count} {list.count === 1 ? 'preparación sin iniciar' : 'preparaciones sin iniciar'}. El cálculo cuenta las compras previstas para días anteriores. Confirma lo recibido antes de preparar.</p>
                    {list.items.map((item) => (
                        <div key={item.id} className="flex gap-3 border-t border-[#E4E1D6] pt-2">
                            <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-[15px] font-bold text-[#13251A]">{item.name} · {item.supplier}</p>
                                <p className="text-sm text-[#4B5A50]">Con merma · {item.gross} {item.unit}</p>
                                {!!item.ordered && <p className="text-[15px] text-[#13251A]">Por recibir · {item.ordered} × {item.size} {item.unit}</p>}
                                {item.verify && <p className="text-[15px] font-bold text-[#B42318]">Revisa la entrega del {weekdayLong(item.verify)} antes de comprar.</p>}
                                {!!item.packs && <p className="text-[15px] text-[#13251A]">Comprar · {item.packs} × {item.size} {item.unit}</p>}
                            </div>
                            <p className="text-[15px] font-bold tabular-nums text-[#13251A]">{item.packs ? money(item.cost) : item.ordered ? '' : 'Previsto'}</p>
                        </div>
                    ))}
                    {!covered && <ActionButton label={buying ? 'Revisar compras' : 'Revisar órdenes'} variant="text" onClick={() => go('purchases')} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                    {buying && <ActionButton label="Copiar lista por proveedor" variant="text" onClick={() => void copy()} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                    {feedback && <p className="text-sm font-bold text-[#1E4D2B]" aria-live="polite">{feedback}</p>}
                </div>
            )}
        </div>
    );
}

function DayDetails({ plan, brief, index, open, go, close }: { plan: ReturnType<typeof dayPlan>; brief: Brief; index: Index; open: (order: Order) => void; go: (target: DayTarget) => void; close: () => void }) {
    const [day, setDay] = useState<'today' | 'tomorrow'>(!plan.todayRows.length && plan.tomorrowRows.length ? 'tomorrow' : 'today');
    const [limit, setLimit] = useState(8);
    const date = plan[day];
    const rows = day === 'today' ? plan.todayRows : plan.tomorrowRows;
    const shopping = brief.shopping[date];
    const earlier = Object.values(brief.shopping).find((d) => d.date < date && (d.buy.length || d.waiting.length));
    const deliveries = rows.filter((item) => item.kind === 'delivery');
    const balance = deliveries.reduce((sum, item) => sum + item.balance, 0);
    const work = dayWork(rows);
    const carry = rows.some((row) => row.at.slice(0, 10) < date);
    const leave = (target: DayTarget) => { close(); go(target); };
    return (
        <Sheet title="Agenda" onClose={close}>
            <Segmented label="Día" value={day} onChange={(value) => { setDay(value); setLimit(8); }} options={[{ value: 'today', label: 'Hoy' }, { value: 'tomorrow', label: 'Mañana' }]} />
            <div className="mt-4 space-y-1">
                <h3 className="font-display text-xl font-extrabold text-[#13251A]">{weekdayLong(date)}</h3>
                {rows.length ? (
                    <>
                        <p className="text-[15px] text-[#4B5A50]">{work} {work === 1 ? 'preparación' : 'preparaciones'} · {deliveries.length} {deliveries.length === 1 ? 'entrega' : 'entregas'}</p>
                        {!!deliveries.length && <p className="text-[15px] font-bold text-[#1E4D2B]">{balance ? `${money(balance)} pendientes en estos pedidos` : 'Todas las entregas están pagadas'}</p>}
                        {carry && <p className="text-sm text-[#4B5A50]">Incluye pendientes de días anteriores.</p>}
                    </>
                ) : <p className="text-[15px] text-[#4B5A50]">Sin preparaciones ni entregas pendientes.</p>}
            </div>
            <div className="mt-3 space-y-2">
                {earlier && <ActionButton label={`Revisar pendientes del ${weekdayLong(earlier.date)}`} variant="text" onClick={() => leave('purchases')} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                {shopping && <Shopping key={date} list={shopping} go={leave} />}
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

export type SetupAction = NonNullable<ReturnType<typeof overview>['setup']>['action'];

/** Vender, tomar pedido, preparar y registrar compra, más los avisos del día (DailyActions de la app). */
function DailyActions({ color, actions, alerts, go }: { color: string; actions: { label: string; Icon: typeof Clock; onClick: () => void }[]; alerts: Alert[]; go: (target: DayTarget) => void }) {
    return (
        <div className="space-y-2 px-4 pb-4 sm:px-6">
            <div className="flex flex-wrap gap-2 [&>*]:min-w-[8.25rem] [&>*]:flex-1 [&>*]:basis-[46%]">
                {actions.map(({ label, Icon, onClick }) => (
                    <button key={label} type="button" onClick={onClick} className="press flex min-h-[60px] items-center gap-2 rounded-2xl bg-[#F6F5F0] p-3 text-left text-[15px] font-bold" style={{ color }}>
                        <Icon className="h-[21px] w-[21px] shrink-0" aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>
            {!!alerts.length && (
                <div className="divide-y divide-[#E4E1D6] rounded-[20px] border border-[#E4E1D6] px-3">
                    {alerts.map((alert) => <AlertRow key={alert.page} alert={alert} go={go} />)}
                </div>
            )}
        </div>
    );
}

export function TodayPanel({ data, open, showOrders, setupAction, go, startOrder }: { data: Workshop; open: (order: Order) => void; showOrders: (filter: 'open' | 'due') => void; setupAction: (action: SetupAction) => void; go: (target: DayTarget) => void; startOrder: () => void }) {
    const { due, setup } = useMemo(() => overview(data), [data]);
    const lines = useMemo(() => data.orders.filter(openOrder), [data.orders]);
    const now = useScheduleTime(lines);
    const plan = useMemo(() => dayPlan(lines, now), [lines, now]);
    const brief = useMemo(() => dailyBrief(data, plan), [data, plan]);
    const canOrder = useMemo(() => orderEntry(data).kind === 'order', [data]);
    const index = useMemo<Index>(() => ({ customers: new Map(data.customers.map((c) => [c.id, c.name])) }), [data.customers]);
    const colors = palette(data.identity?.theme);
    const name = data.identity?.name ?? data.shop.name;
    const [expanded, setExpanded] = useState(false);
    const [showExample, toggleExample] = useState(false);
    const [making, setMaking] = useState(false);
    const [route, showRoute] = useState(false);
    const choose = setup?.mode === 'choose' && !making;
    const upcoming = plan.todayRows.length + plan.tomorrowRows.length > 0;
    const work = dayWork(plan.todayRows);
    const shoppingAlert = brief.shoppingAlert;
    const target = (t: DayTarget) => (t === 'open' || t === 'due' ? showOrders(t) : go(t));
    const actions = [
        { label: 'Vender', Icon: HandCoins, onClick: () => setupAction({ kind: 'sell', product: undefined }), visible: !!data.products.length && setup?.mode !== 'direct' },
        { label: 'Tomar pedido', Icon: PackagePlus, onClick: startOrder, visible: canOrder },
        { label: 'Preparar pedidos', Icon: ChefHat, onClick: () => showOrders('open'), visible: lines.some((o) => o.status === 'confirmed' || o.status === 'preparing') },
        { label: 'Registrar compra', Icon: Receipt, onClick: () => go('purchases'), visible: true },
    ].filter((a) => a.visible);
    const metric = 'press min-h-[50px] w-full text-left';
    const stacked = brief.collectionLabel.length > 8;

    return (
        <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_1px_0_rgba(19,37,26,0.06),0_8px_20px_-12px_rgba(19,37,26,0.25)]">
            <section className="p-5 text-[#F6F5F0] sm:p-7" style={{ background: colors.color }}>
                <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#E9D9AE]">{choose ? 'Primeros pasos' : setup ? `Primera venta · Paso ${setup.step} de ${setup.total}` : weekdayLong(plan.today)}</p>
                        <h1 className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-tight text-white">{name}</h1>
                    </div>
                    <SomaMascot pose={setup ? 'notebook' : 'calendar'} size={68} />
                </div>
                {!setup && (
                    <>
                        {/* Como la app: lado a lado si caben; si no (o el importe es largo), una cifra por fila. */}
                        <div className="@container mt-4 border-t border-white/20 pt-3">
                            <div className={`flex flex-col ${stacked ? '' : '@[22rem]:flex-row @[22rem]:gap-5'}`}>
                                <button type="button" onClick={() => showOrders('open')} className={`${metric} flex items-center justify-between gap-2 ${stacked ? '' : '@[22rem]:block @[22rem]:flex-1'}`}>
                                    <span className="block text-[15px] text-[#F6F5F0]">Entregas hoy</span>
                                    <span className="flex items-center gap-1 font-display text-2xl font-extrabold text-white">{brief.scheduled}<ChevronRight className="h-4 w-4 text-[#E9D9AE]" aria-hidden="true" /></span>
                                </button>
                                <span className={`h-px bg-white/20 ${stacked ? '' : '@[22rem]:h-auto @[22rem]:w-px'}`} aria-hidden="true" />
                                <button type="button" onClick={() => showOrders('due')} className={`${metric} flex items-center justify-between gap-2 ${stacked ? '' : '@[22rem]:block @[22rem]:flex-[1.45]'}`}>
                                    <span className="block text-[15px] text-[#F6F5F0]">Por cobrar hasta hoy</span>
                                    <span className="flex items-center gap-1 font-display text-2xl font-extrabold text-white">{brief.collectionLabel}<ChevronRight className="h-4 w-4 text-[#E9D9AE]" aria-hidden="true" /></span>
                                </button>
                            </div>
                        </div>
                        {brief.past > 0 && <p className="mt-2 text-sm text-[#F6F5F0]">{brief.past === 1 ? '1 entrega pendiente de días anteriores' : `${brief.past} entregas pendientes de días anteriores`}</p>}
                        {due > brief.collect && <p className="mt-1 text-sm text-[#F6F5F0]">{money(due - brief.collect)} por cobrar después de hoy</p>}
                    </>
                )}
                {setup && !choose && (
                    <div className="mt-4 flex gap-1.5" aria-hidden="true">
                        {Array.from({ length: setup.total }, (_, i) => (
                            <span key={i} className="h-[5px] flex-1 rounded-full" style={{ background: i < setup.step ? '#E9D9AE' : colors.deep }} />
                        ))}
                    </div>
                )}
            </section>
            {choose ? (
                <div className="space-y-1 p-[18px] sm:px-6">
                    <h2 className="font-display text-xl font-extrabold text-[#13251A]">¿Qué quieres hacer primero?</h2>
                    <div className="divide-y divide-[#E4E1D6]">
                        <TaskRow Icon={Tag} title="Vender un producto" hint="Ya sabes el precio. Registra el artículo y cobra al entregarlo." onClick={() => setupAction({ kind: 'product' })} />
                        <TaskRow Icon={Calculator} title="Calcular cuánto cobrar" hint="Si elaboras lo que vendes, suma materiales, tiempo y gastos." onClick={() => setMaking(true)} />
                        <TaskRow Icon={Receipt} title="Registrar una compra" hint="Anota lo que recibiste y cuánto pagaste o quedaste debiendo." onClick={() => go('purchases')} />
                    </div>
                </div>
            ) : setup?.mode === 'direct' ? (
                <div className="space-y-3 p-[18px] sm:px-6">
                    <h2 className="font-display text-xl font-extrabold text-[#13251A]">{setup.title}</h2>
                    <p className="text-[15px] text-[#4B5A50]">{setup.help}</p>
                    <ActionButton label={setup.label} onClick={() => setupAction(setup.action)} className="w-full" />
                    <TaskRow Icon={PlusCircle} title="Añadir otro producto" hint="Guarda otro artículo antes de vender." onClick={() => setupAction({ kind: 'product' })} />
                </div>
            ) : setup && (
                <div className="space-y-3 p-[18px] sm:px-6">
                    {setup.mode === 'choose' && (
                        <button type="button" onClick={() => setMaking(false)} className="press flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-[#1E4D2B]">
                            <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />Otras formas de empezar
                        </button>
                    )}
                    <button type="button" aria-expanded={route} onClick={() => showRoute(!route)} className="press flex min-h-11 w-full items-center gap-1.5 text-left text-[15px] font-bold text-[#1E4D2B]">
                        <span className="flex-1">{route ? 'Ocultar recorrido' : 'Cómo llegar a tu primera venta'}</span>
                        <ChevronDown className={`h-[18px] w-[18px] transition-transform ${route ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    {route && (
                        <ol className="space-y-1.5">
                            {setup.milestones.map(({ done, label }, i) => {
                                const now = i + 1 === setup.step;
                                const Icon = done ? CheckCircle2 : now ? CircleDot : Circle;
                                return (
                                    <li key={label} className="flex items-center gap-2">
                                        <Icon className={`h-[18px] w-[18px] shrink-0 ${done || now ? 'text-[#1E4D2B]' : 'text-[#4B5A50]'}`} aria-hidden="true" />
                                        <span className={`text-[15px] ${now ? 'font-bold text-[#13251A]' : 'text-[#4B5A50]'}`}>{i + 1}. {label}{now ? ' · Ahora' : done ? ' · Listo' : ''}</span>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                    <h2 className="font-display text-xl font-extrabold text-[#13251A]">{setup.title}</h2>
                    <p className="text-[15px] text-[#4B5A50]">{setup.help}</p>
                    {'example' in setup && <button type="button" aria-expanded={showExample} onClick={() => toggleExample(!showExample)} className="press flex min-h-12 w-full items-center gap-2.5 rounded-2xl bg-[#F6F5F0] px-4 text-left text-[15px] font-bold text-[#1E4D2B]">
                        <Lightbulb className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span className="flex-1">{showExample ? 'Ocultar ejemplo' : 'Ver ejemplo con brownies'}</span>
                        <ChevronDown className={`h-[18px] w-[18px] transition-transform ${showExample ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>}
                    {'example' in setup && showExample && <p className="text-[15px] text-[#13251A]">{setup.example}</p>}
                    <ActionButton label={setup.label} onClick={() => setupAction(setup.action)} className="w-full" />
                    {setup.step === 1 && <TaskRow Icon={ShoppingCart} title="Hice una compra" hint="Registra lo recibido y el pago o la deuda." onClick={() => go('purchases')} />}
                    {setup.step === 1 && <ActionButton label="Prefiero empezar por la receta" variant="text" onClick={() => setupAction({ kind: 'recipe' })} className="w-full" />}
                    {(data.activity !== 'preparations' || data.stock.manualProducts) && setup.step === 2 && !data.products.length && (
                        <TaskRow Icon={Tag} title="Vender sin receta" hint="Registra el artículo y su precio si ya está listo para vender." onClick={() => setupAction({ kind: 'product' })} />
                    )}
                    {setup.step === 2 && <ActionButton label="Añadir otro ingrediente" variant="text" onClick={() => setupAction({ kind: 'offer' })} className="w-full" />}
                </div>
            )}
            {plan.first && (
                <div className="px-4 sm:px-6">
                    <ActionRow item={plan.first} today={plan.today} index={index} open={open} />
                    {shoppingAlert && <div className="border-t border-[#E4E1D6]"><AlertRow alert={shoppingAlert} go={target} /></div>}
                    <button
                        type="button"
                        onClick={upcoming ? () => setExpanded(true) : () => showOrders('open')}
                        className="press flex min-h-12 w-full items-center gap-2 border-t border-[#E4E1D6] text-left text-[15px] font-bold text-[#1E4D2B]"
                    >
                        <CalendarDays className="h-5 w-5" aria-hidden="true" />
                        <span className="flex-1">{upcoming ? 'Ver agenda' : 'Ver próximos pedidos'}{work > 0 ? ` · ${work} ${work === 1 ? 'preparación hoy' : 'preparaciones hoy'}` : ''}</span>
                        <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                </div>
            )}
            {expanded && <DayDetails plan={plan} brief={brief} index={index} open={open} go={target} close={() => setExpanded(false)} />}
            {(!setup || data.products.length > 0 || brief.alerts.length > 0) && (
                <div className={plan.first || setup ? 'border-t border-[#E4E1D6] pt-4' : 'pt-4'}>
                    <DailyActions color={colors.color} actions={actions} go={target} alerts={plan.first ? brief.alerts.filter((a) => a !== shoppingAlert) : brief.alerts} />
                </div>
            )}
        </div>
    );
}
