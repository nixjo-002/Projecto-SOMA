"use client";

import { useMemo, useState } from 'react';
import { AlertTriangle, ChefHat, ChevronRight, PackagePlus, Search } from 'lucide-react';
import { ActionButton, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { todayEcuador } from '@/lib/business/format';
import { rawAmount, stockValue, type Lot } from '@/lib/business/inventory';
import { money, numberField, offerLabel, type Offer, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { currentIds } from '@/lib/business/offerHistory';
import { expired, horizon, replenishment } from '@/lib/business/replenishment';
import { splitPurchase } from '@/lib/business/supplyOrders';
import { initialPayment, PurchasePaymentFields } from './PurchasePaymentFields';
import { discardLot, purchaseStock, setMinimum } from './businessApi';
import { ItemInitial } from './ItemInitial';
import { SupplyForm, SupplyOrdersSheet } from './SuppliersPanel';

// Inventario, con las reglas de la app (mobile/src/business/InventoryPanel.tsx y
// ReplenishmentPanel.tsx): lo disponible en insumos y preparaciones, la reposición de los
// próximos 7 días, el historial, y registrar una compra, dar de baja un lote o fijar el mínimo de
// un insumo. Las órdenes a proveedores (con su cuenta por pagar) siguen en la app.

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Buy = { kind: 'buy'; offer?: Offer; packs?: number; cents?: number; replace?: Offer };
type Task = Buy | { kind: 'discard'; lot: Lot } | { kind: 'minimum'; offer?: Offer } | { kind: 'order'; offer: Offer; packs: number } | { kind: 'orders' };
type Row = ReturnType<typeof replenishment>[number];

const EVENT_LABELS = { purchase: 'Compra', opening: 'Inventario inicial', discard: 'Baja', start: 'Consumo', finish: 'Costo del pedido', count: 'Recuento físico', return: 'Reintegro por cancelación' } as const;
const lotCount = (n: number) => (n === 1 ? '1 lote' : `${n} lotes`);
const ymd = (day: string) => day.split('-').reverse().join('/');

function describe(data: Workshop, l: Lot) {
    const offer = data.offers.find((o) => o.id === l.offer);
    const actual = l.purchasedOffer ? data.offers.find((o) => o.id === l.purchasedOffer) : undefined;
    const recipe = data.recipes.find((r) => r.id === l.recipe);
    return {
        name: offer?.name ?? recipe?.name ?? 'Existencia',
        origin: actual ? `${actual.supplier} · Sustituye a ${offer?.supplier}` : (offer?.supplier ?? `Receta versión ${recipe?.revision}`),
        unit: offer?.unit ?? 'porciones',
        amount: l.recipe ? l.remaining : l.remaining / 100,
    };
}

function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#4B5A50]" aria-hidden="true" />
            <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${fieldClass} pl-11`} />
        </div>
    );
}

function useInventory(data: Workshop) {
    const today = data.stock.today ?? todayEcuador();
    return useMemo(() => {
        const { lots } = data.stock;
        const end = horizon(today);
        const fresh = lots.filter((l) => !expired(l, today));
        const stale = lots.filter((l) => expired(l, today));
        const rows = replenishment(data, today);
        return {
            today,
            totals: stockValue(fresh),
            stale,
            staleValue: stockValue(stale).total,
            soon: lots.filter((l) => l.expiry && l.expiry >= today && l.expiry <= end).length,
            rows,
            alerts: rows.filter((r) => r.packs || r.low || r.beforeDelivery).length,
        };
    }, [data, today]);
}

/** Resumen del inventario en el tablero; abre el inventario completo. */
export function InventoryCard({ data, refresh, prepare }: Props & { prepare: () => void }) {
    const [open, setOpen] = useState<null | 'lots' | 'restock'>(null);
    const inv = useInventory(data);
    const { totals } = inv;
    return (
        <Card>
            <Eyebrow>Inventario disponible</Eyebrow>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[#13251A]">{money(totals.total)}</p>
            {totals.total > 0 && (
                <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-[#F6F5F0]" aria-hidden="true">
                    <span className="grow-in bg-[#1E4D2B]" style={{ flexGrow: totals.supplies }} />
                    <span className="grow-in bg-[#C9A24A]" style={{ flexGrow: totals.prepared }} />
                </div>
            )}
            <dl className="mt-3 space-y-1.5 text-[15px]">
                <div className="flex justify-between gap-3"><dt className="flex items-center gap-2 text-[#4B5A50]"><span className="h-2.5 w-2.5 rounded-full bg-[#1E4D2B]" aria-hidden="true" />Insumos · {lotCount(totals.count)}</dt><dd className="font-bold tabular-nums text-[#13251A]">{money(totals.supplies)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="flex items-center gap-2 text-[#4B5A50]"><span className="h-2.5 w-2.5 rounded-full bg-[#C9A24A]" aria-hidden="true" />Preparaciones · {lotCount(data.stock.lots.length - inv.stale.length - totals.count)}</dt><dd className="font-bold tabular-nums text-[#13251A]">{money(totals.prepared)}</dd></div>
            </dl>
            {(inv.stale.length > 0 || inv.soon > 0) && (
                <div className="mt-3 space-y-1">
                    {inv.stale.length > 0 && <p className="flex items-center gap-2 text-[15px] font-semibold text-[#B42318]"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />Por dar de baja · {lotCount(inv.stale.length)} · {money(inv.staleValue)}</p>}
                    {inv.soon > 0 && <p className="text-[15px] text-[#4B5A50]">Caducidad en 7 días o menos · {inv.soon}</p>}
                </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2 [&>*]:min-w-[12rem] [&>*]:flex-1 [&>*]:whitespace-nowrap">
                <ActionButton label="Ver inventario" variant="text" onClick={() => setOpen('lots')} icon={<ChevronRight className="h-5 w-5" aria-hidden="true" />} className="flex-row-reverse rounded-2xl bg-[#F6F5F0]" />
                {inv.alerts > 0 && <ActionButton label={`Reponer · ${inv.alerts}`} variant="text" tone="danger" onClick={() => setOpen('restock')} className="rounded-2xl bg-[#FBE7E3]" />}
            </div>
            {/* Como la app: cocinar para vender sin tomar un pedido. */}
            {data.recipes.length > 0 && data.stock.inventoryMode !== 'off' && (
                <button type="button" onClick={prepare} className="press mt-2 flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[#F6F5F0] px-4 py-2 text-left">
                    <ChefHat className="h-[22px] w-[22px] shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-[#13251A]">Preparar para vender</span>
                        <span className="block text-sm text-[#4B5A50]">Convierte ingredientes en porciones sin tomar un pedido.</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                </button>
            )}
            {open && <InventorySheet data={data} refresh={refresh} initial={open} close={() => setOpen(null)} />}
        </Card>
    );
}

function InventorySheet({ data, refresh, initial, close }: Props & { initial: 'lots' | 'restock'; close: () => void }) {
    const [mode, setMode] = useState<'lots' | 'restock' | 'events'>(initial);
    const [task, setTask] = useState<Task | null>(null);
    const [query, setQuery] = useState('');
    const inv = useInventory(data);
    const { lots, events } = data.stock;

    if (task?.kind === 'order') return <SupplyForm data={data} refresh={refresh} initial={{ offer: task.offer.id, packs: task.packs, expected: inv.today }} close={() => setTask(null)} />;
    if (task?.kind === 'orders') return <SupplyOrdersSheet data={data} refresh={refresh} close={() => setTask(null)} />;
    if (task) {
        const titles = { buy: 'Registrar compra', discard: 'Dar de baja', minimum: 'Reserva mínima' } as const;
        return (
            <Sheet title={titles[task.kind]} onClose={() => setTask(null)}>
                {task.kind === 'minimum'
                    ? <MinimumForm data={data} refresh={refresh} initial={task.offer} done={() => setTask(null)} />
                    : <StockForm data={data} refresh={refresh} task={task} today={inv.today} done={() => setTask(null)} />}
            </Sheet>
        );
    }

    const q = normalize(query.trim());
    const match = (text: string) => !q || normalize(text).includes(q);
    const shownLots = lots.filter((l) => { const i = describe(data, l); return match(`${i.name} ${i.origin}`); });
    const shownRows = inv.rows.filter((r) => match(`${r.offer.name} ${r.offer.supplier}`));
    const shownEvents = events.filter((e) => match(`${e.detail.name} ${EVENT_LABELS[e.kind]}`));
    const count = mode === 'lots' ? lots.length : mode === 'restock' ? inv.rows.length : events.length;

    return (
        <Sheet title="Inventario" onClose={close}>
            <div className="space-y-4">
                {data.offers.length > 0
                    ? <ActionButton label="Registrar compra" icon={<PackagePlus className="h-5 w-5" aria-hidden="true" />} onClick={() => setTask({ kind: 'buy' })} className="w-full" />
                    : <InlineNotice>Registra tus insumos en «Insumos y recetas» para empezar a comprar.</InlineNotice>}
                <Segmented label="Sección del inventario" value={mode} onChange={(m) => { setMode(m); setQuery(''); }} options={[{ value: 'lots', label: 'Lotes' }, { value: 'restock', label: 'Reponer' }, { value: 'events', label: 'Historial' }]} />
                {count > 5 && <SearchBox value={query} onChange={setQuery} label={mode === 'lots' ? 'Buscar existencia o proveedor' : mode === 'restock' ? 'Buscar insumo o proveedor' : 'Buscar movimiento'} />}

                {mode === 'lots' && (
                    <>
                        {!lots.length && <p className="text-[15px] text-[#4B5A50]">Las compras y porciones guardadas aparecerán aquí.</p>}
                        <ul className="space-y-2">
                            {shownLots.map((l) => {
                                const item = describe(data, l);
                                const old = expired(l, inv.today);
                                return (
                                    <li key={l.id} className={`rounded-[22px] border p-4 ${old ? 'border-[#F0C7BF] bg-[#FDF5F3]' : 'border-[#E4E1D6] bg-white'}`}>
                                        <div className="flex items-start gap-3">
                                            <ItemInitial name={item.name} prepared={!l.offer} />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[15px] font-bold text-[#13251A]">{item.name}</p>
                                                <p className="text-sm text-[#4B5A50]">{item.origin} · {l.created}</p>
                                                {!!l.expiry && (
                                                    <p className={`mt-0.5 text-sm font-semibold ${old ? 'text-[#B42318]' : 'text-[#13251A]'}`}>
                                                        {old ? 'Vencido · No disponible' : l.expiry === inv.today ? 'Vence hoy' : 'Vence'} · {ymd(l.expiry)}
                                                    </p>
                                                )}
                                            </div>
                                            <p className="shrink-0 text-right"><span className="block text-[15px] font-bold tabular-nums text-[#13251A]">{money(l.value)}</span><span className="text-sm tabular-nums text-[#4B5A50]">{item.amount} {item.unit}</span></p>
                                        </div>
                                        <div className="-mb-2 mt-1 flex justify-end">
                                            <ActionButton label="Dar de baja" variant="text" tone="danger" onClick={() => setTask({ kind: 'discard', lot: l })} />
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}

                {mode === 'restock' && (
                    <>
                        <InlineNotice>Próximos 7 días. Para mantener tu reserva se cubren los pedidos o el consumo semanal de los últimos 28 días, lo que sea mayor.</InlineNotice>
                        {data.offers.length > 0 && <ActionButton label="Definir mínimo" variant="text" onClick={() => setTask({ kind: 'minimum' })} className="w-full" />}
                        {!inv.rows.length && <p className="text-[15px] font-bold text-[#13251A]">Sin reposiciones previstas.</p>}
                        <ul className="space-y-2">{shownRows.map((r) => <RestockRow key={r.offer.id} row={r} order={() => setTask({ kind: 'order', offer: r.offer, packs: r.packs })} orders={() => setTask({ kind: 'orders' })} minimum={() => setTask({ kind: 'minimum', offer: r.offer })} />)}</ul>
                    </>
                )}

                {mode === 'events' && (
                    <>
                        <p className="flex justify-between gap-3 rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px]"><span className="text-[#4B5A50]">Bajas de los últimos 28 días</span><span className="font-bold tabular-nums text-[#13251A]">{money(data.stock.losses ?? 0)}</span></p>
                        <p className="text-sm text-[#4B5A50]">Últimos 50 movimientos. El costo del pedido ya incluye los consumos.</p>
                        <ul className="divide-y divide-[#E4E1D6] rounded-[22px] border border-[#E4E1D6] bg-white">
                            {shownEvents.map(({ version, created, kind, detail: v }) => (
                                <li key={version} className="px-4 py-3">
                                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">{EVENT_LABELS[kind]} · {created}</p>
                                    <p className="flex flex-wrap justify-between gap-x-3 text-[15px]"><span className="font-bold text-[#13251A]">{v.name}</span><span className="font-bold tabular-nums text-[#13251A]">{money(v.cents)}</span></p>
                                    {!!v.amount && <p className="text-sm text-[#4B5A50]">{v.prepared ? v.amount : v.amount / 100} {v.unit} · {v.reason ?? v.supplier}</p>}
                                </li>
                            ))}
                        </ul>
                        {!events.length && <p className="text-[15px] text-[#4B5A50]">Aún no hay movimientos.</p>}
                    </>
                )}
            </div>
        </Sheet>
    );
}

function RestockRow({ row: r, order, orders, minimum }: { row: Row; order: () => void; orders: () => void; minimum: () => void }) {
    const o = r.offer;
    return (
        <li className={`space-y-1.5 rounded-[22px] border p-4 ${r.low || r.beforeDelivery ? 'border-[#F0C7BF] bg-[#FDF5F3]' : 'border-[#E4E1D6] bg-white'}`}>
            <div className="flex items-start gap-3">
                <ItemInitial name={o.name} prepared={false} />
                <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">{o.supplier} · {o.size} {o.unit}</p>
                    <p className="font-display text-lg font-extrabold text-[#13251A]">{o.name}</p>
                </div>
            </div>
            <p className={`text-[15px] font-semibold ${r.low ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{r.available} {o.unit} disponibles · Mínimo {r.minimum} {o.unit}</p>
            <p className="text-sm text-[#4B5A50]">Pedidos · {r.booked} {o.unit} · Promedio semanal · {r.weekly} {o.unit}</p>
            {!!r.order && <p className="text-sm text-[#4B5A50]">Orden #{r.order.number} · {r.arriving ? `${r.arriving} paquetes previstos` : 'Fuera del plazo de esta semana'}</p>}
            {!!r.beforeDelivery && <p className="text-[15px] font-semibold text-[#B42318]">Faltarán existencias el {ymd(r.beforeDelivery)}, antes de la entrega.</p>}
            {r.packs > 0 && <p className="text-[15px] font-bold text-[#13251A]">Compra sugerida · {r.packs} × {o.size} {o.unit}</p>}
            {r.order
                ? <ActionButton label="Revisar orden abierta" variant="text" onClick={orders} className="w-full rounded-2xl bg-white" />
                : r.packs > 0 && <ActionButton label="Preparar orden" onClick={order} className="w-full" />}
            <ActionButton label="Ajustar mínimo" variant="text" tone="muted" onClick={minimum} className="w-full" />
        </li>
    );
}

function useSubmit(data: Workshop, refresh: () => Promise<unknown>, done: () => void) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    // Sin mensaje no se pide confirmación (el mínimo se guarda directo, como en la app).
    async function submit(title: string, message: string, action: () => Promise<unknown>, danger = false) {
        if (message && !(await somaConfirm({ title, message, confirmText: title, danger }))) return;
        setBusy(true);
        setError('');
        try {
            await action();
            await refresh();
            done();
        } catch (e) {
            setError((e as Error).message);
            // Si el inventario cambió en otro aparato, el próximo intento ya lleva la versión nueva.
            if (/inventario/i.test((e as Error).message)) void refresh();
        } finally {
            setBusy(false);
        }
    }
    return { busy, error, setError, submit, version: data.stock.version };
}

/** «Registrar compra» fuera del inventario (Compras del día), con el precio y el sustituto elegidos ahí. */
export function BuySheet({ data, refresh, buy, close }: Props & { buy: Omit<Buy, 'kind'> & { offer: Offer }; close: () => void }) {
    const today = data.stock.today ?? todayEcuador();
    return (
        <Sheet title={buy.replace ? 'Comprar sustituto' : 'Registrar compra'} onClose={close}>
            <StockForm data={data} refresh={refresh} task={{ kind: 'buy', ...buy }} today={today} done={close} back="Volver a compras" />
        </Sheet>
    );
}

function StockForm({ data, refresh, task, today, done, back = 'Volver al inventario' }: Props & { task: Extract<Task, { kind: 'buy' | 'discard' }>; today: string; done: () => void; back?: string }) {
    const lot = task.kind === 'discard' ? task.lot : null;
    const plan = task.kind === 'buy' && task.offer ? task : null;
    const current = useMemo(() => (lot || plan ? new Set<string>() : currentIds(data.offers)), [data.offers, lot, plan]);
    const [id, pick] = useState(plan?.offer?.id ?? data.offers.find((o) => current.has(o.id))?.id ?? '');
    const offer = data.offers.find((o) => o.id === id);
    const item = lot ? describe(data, lot) : null;
    const [quantity, setQuantity] = useState(String(item?.amount ?? plan?.packs ?? 1));
    const [price, setPrice] = useState('');
    const [expiry, setExpiry] = useState('');
    const [payment, setPayment] = useState(initialPayment);
    const [reason, setReason] = useState(lot && expired(lot, today) ? 'Caducidad' : '');
    const { busy, error, setError, submit, version } = useSubmit(data, refresh, done);
    const target = plan?.replace;
    const suggested = offer && /^\d{1,6}$/.test(quantity) ? (((plan?.cents ?? offer.cents) * Number(quantity)) / 100).toFixed(2) : '';
    const label = item ? `Cantidad · ${item.unit}` : 'Paquetes';

    async function review() {
        try {
            if (lot && item) {
                const amount = lot.recipe ? numberField(quantity, 'Porciones', false, 1, lot.remaining) : rawAmount(quantity, item.unit, 'Cantidad');
                if (amount > lot.remaining || !reason.trim()) throw new Error('Revisa la cantidad disponible y escribe el motivo.');
                await submit('Dar de baja', `${item.name} · ${quantity} ${item.unit}\n${reason.trim()}\nSe descontará de este lote.`, () => discardLot({ version, lot: lot.id, amount, reason: reason.trim() }), true);
            } else if (offer) {
                const packs = numberField(quantity, 'Paquetes', false, 1, 100000);
                const cents = numberField(price || suggested, 'Total de la compra', true, 1, 1e10);
                const split = splitPurchase(cents, payment);
                await submit(
                    target ? 'Aceptar y sustituir' : 'Registrar compra',
                    `${offer.name} · ${offer.supplier}\n${packs} × ${offer.size} ${offer.unit} al inventario\nTotal · ${money(cents)}\nSalida de caja · ${money(split.paid)}${split.remaining ? `\nPor pagar · ${money(split.remaining)} hasta el ${ymd(payment.due)}` : ''}\nSOMA registra la compra una sola vez. No agregues otro gasto.${expiry ? `\nCaducidad · ${ymd(expiry)}` : ''}${target ? `\nConfirmo que este insumo es equivalente. Todo el lote se usará para recetas de ${target.supplier} · ${target.size} ${target.unit}.` : ''}`,
                    () => purchaseStock({ version, offer: offer.id, packs, cents, expiry: expiry || undefined, replace: target?.id, ...(split.remaining ? { paid: split.paid, due: split.due } : {}) }),
                );
            } else {
                setError('Elige el insumo que compraste.');
            }
        } catch (e) {
            setError((e as Error).message);
        }
    }

    const choices = data.offers.filter((o) => current.has(o.id));
    return (
        <div className="space-y-4">
            {item ? (
                <p className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]"><span className="font-bold">{item.name}</span><br /><span className="text-[#4B5A50]">Disponible · {item.amount} {item.unit} · {item.origin}</span></p>
            ) : plan && offer ? (
                <p className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]"><span className="font-bold">{offer.name} · {offer.supplier}</span><br /><span className="text-[#4B5A50]">{offer.size} {offer.unit} por paquete · {money(plan.cents ?? offer.cents)}</span>{target && <><br /><span className="text-[#13251A]">Sustituye a {target.supplier} · {target.size} {target.unit}. Comprueba composición, calidad y alérgenos antes de continuar.</span></>}</p>
            ) : (
                <div>
                    <label htmlFor="stock-offer" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Insumo y presentación</label>
                    <select id="stock-offer" className={fieldClass} value={id} onChange={(e) => { pick(e.target.value); setPayment(initialPayment); setExpiry(''); setPrice(''); setError(''); }}>
                        {choices.map((o) => <option key={o.id} value={o.id}>{o.name} · {offerLabel(o)}</option>)}
                    </select>
                </div>
            )}
            <div>
                <label htmlFor="stock-quantity" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">{label}</label>
                <input id="stock-quantity" className={fieldClass} inputMode="decimal" autoComplete="off" value={quantity} aria-invalid={!!error || undefined} onChange={(e) => { setQuantity(e.target.value); setPrice(''); setError(''); }} />
            </div>
            {lot ? (
                <div>
                    <label htmlFor="stock-reason" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Motivo</label>
                    <input id="stock-reason" className={fieldClass} maxLength={160} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} placeholder="Caducidad, daño, prueba…" />
                </div>
            ) : (
                <>
                    <div>
                        <label htmlFor="stock-price" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Total de la compra</label>
                        <MoneyInput id="stock-price" value={price} placeholder={suggested} onChange={(e) => { setPrice(e.target.value); setError(''); }} />
                        <InlineNotice>Si lo dejas vacío se aplica el precio registrado del insumo. Esta compra conserva su costo propio.</InlineNotice>
                    </div>
                    <div>
                        <label htmlFor="stock-expiry" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Caducidad del lote <span className="font-normal text-[#4B5A50]">(opcional)</span></label>
                        <input id="stock-expiry" type="date" className={fieldClass} min={today} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                    </div>
                    <PurchasePaymentFields id="stock-payment" payment={payment} change={(p) => { setPayment(p); setError(''); }} today={today}
                        total={/^\d+([.,]\d{1,2})?$/.test((price || suggested).trim()) ? Math.round(Number((price || suggested).replace(',', '.')) * 100) : undefined} />
                </>
            )}
            {error && <InlineNotice error>{error}</InlineNotice>}
            <ActionButton label={lot ? 'Revisar baja' : 'Revisar compra'} busy={busy} tone={lot ? 'danger' : 'forest'} onClick={review} className="w-full" />
            <ActionButton label={back} variant="text" disabled={busy} onClick={done} className="w-full" />
        </div>
    );
}

function MinimumForm({ data, refresh, initial, done }: Props & { initial?: Offer; done: () => void }) {
    const [id, pick] = useState(initial?.id ?? data.offers[0]?.id ?? '');
    const item = data.offers.find((o) => o.id === id) ?? data.offers[0];
    const [amount, change] = useState(String((item?.minimum ?? 0) / 100));
    const { busy, error, setError, submit } = useSubmit(data, refresh, done);
    if (!item) return null;

    async function save() {
        try {
            const minimum = /^0([.,]0{1,2})?$/.test(amount.trim()) ? 0 : rawAmount(amount, item.unit, 'Mínimo');
            await submit('Guardar mínimo', '', () => setMinimum({ offer: item.id, previous: item.minimum ?? 0, minimum }));
        } catch (e) {
            setError((e as Error).message);
        }
    }

    return (
        <div className="space-y-4">
            {initial ? (
                <p className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] font-bold text-[#13251A]">{item.name} · {offerLabel(item)}</p>
            ) : (
                <div>
                    <label htmlFor="minimum-offer" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Insumo</label>
                    <select id="minimum-offer" className={fieldClass} value={item.id} onChange={(e) => { const o = data.offers.find((x) => x.id === e.target.value); if (!o) return; pick(o.id); change(String((o.minimum ?? 0) / 100)); setError(''); }}>
                        {data.offers.map((o) => <option key={o.id} value={o.id}>{o.name} · {offerLabel(o)} · {o.created_at.slice(0, 10)}</option>)}
                    </select>
                </div>
            )}
            <div>
                <label htmlFor="minimum-amount" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Mínimo · {item.unit}</label>
                <input id="minimum-amount" className={fieldClass} inputMode="decimal" autoComplete="off" value={amount} aria-invalid={!!error || undefined} onChange={(e) => { change(e.target.value); setError(''); }} />
                <InlineNotice>Se aplica solo a esta presentación. Usa 0 para quitar la reserva.</InlineNotice>
            </div>
            {error && <InlineNotice error>{error}</InlineNotice>}
            <ActionButton label="Guardar mínimo" busy={busy} onClick={save} className="w-full" />
            <ActionButton label="Volver al inventario" variant="text" disabled={busy} onClick={done} className="w-full" />
        </div>
    );
}
