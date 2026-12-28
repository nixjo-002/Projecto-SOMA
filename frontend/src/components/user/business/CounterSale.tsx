"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Minus, Pencil, Plus, PlusCircle, Trash2 } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import {
    capacity, cartItems, counterChoices, counterInput, counterTotal, directBalance, madeSeparately, manualRecipeCost, putLine,
    type Choice, type Line,
} from '@/lib/business/counterSale';
import { todayEcuador } from '@/lib/business/format';
import { orderEntry, saleUnit } from '@/lib/business/guidance';
import { money, portions, type Workshop } from '@/lib/business/model';
import { searchRows } from '@/lib/business/navigation';
import { palette } from '@/lib/business/panelIdentity';
import { counterCart, type CounterReview } from './businessApi';
import { ProductCover } from './ProductsPanel';

// «Vender ahora» de la app (mobile/src/business/CounterSaleSheet.tsx y CounterGrid.tsx; lib/business/counterSale.ts
// copiado tal cual): vender lo que ya está listo o con costo manual, en un carrito, y cobrarlo en el momento.
// El costo y la ganancia los calcula el backend (counter-cart sin confirmar) antes de registrar.

const Small = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-[#4B5A50]">{children}</p>;

/** Cuadrícula de productos (CounterGrid de la app): tocar suma una unidad; con costo manual abre el formulario. */
function CounterGrid({ items, cart, color, add }: { items: Choice[]; cart: Line[]; color: string; add: (choice: Choice) => void }) {
    const [term, setTerm] = useState('');
    const rows = searchRows(items, term, (o) => o.product.name);
    return (
        <div className="space-y-3">
            {items.length > 5 && <input type="search" aria-label="Buscar producto" placeholder="Buscar producto" className={fieldClass} value={term} onChange={(e) => setTerm(e.target.value)} />}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {rows.map((choice) => {
                    const p = choice.product;
                    const line = cart.find((l) => l.choice.product.id === p.id);
                    const left = capacity(choice, cart) - (line?.quantity ?? 0);
                    const Icon = !choice.available ? Pencil : left ? PlusCircle : CheckCircle2;
                    return (
                        <button key={p.id} type="button" disabled={!left && !!choice.available} onClick={() => add(choice)}
                            aria-label={`${p.name}, ${money(line?.price ?? p.price)}${line ? `, ${line.quantity} en el carrito` : ''}. ${choice.available ? 'Añadir una unidad' : 'Indicar el costo'}`}
                            className="press flex flex-col gap-1.5 rounded-[20px] border bg-white p-3 text-left disabled:opacity-60" style={{ borderColor: line ? color : '#E4E1D6' }}>
                            <span className="relative flex h-[78px] items-center justify-center">
                                <ProductCover product={p} size="lg" />
                                {!!line && <span className="absolute -right-1 -top-1 rounded-full px-2.5 py-1 text-[15px] font-bold text-white" style={{ background: color }}>×{line.quantity}</span>}
                            </span>
                            <span className="flex-1 text-[15px] font-bold text-[#13251A]">{p.name}</span>
                            <span className="text-sm text-[#4B5A50]">{!choice.available ? 'Con costo manual' : left ? `${left} disponibles` : 'Sin más unidades'}</span>
                            <span className="flex items-center gap-1">
                                <span className="flex-1 text-[17px] font-bold tabular-nums" style={{ color }}>{money(line?.price ?? p.price)}</span>
                                <Icon className="h-6 w-6" style={{ color }} aria-hidden="true" />
                            </span>
                        </button>
                    );
                })}
            </div>
            {!rows.length && items.length > 0 && <Small>Sin resultados.</Small>}
        </div>
    );
}

/** Una línea del carrito con sumar, restar o quitar (CartRow de la app). */
function CartRow({ line, cart, edit, change, color }: { line: Line; cart: Line[]; edit: () => void; change: (quantity: number) => void; color: string }) {
    const { choice, quantity, price } = line;
    const p = choice.product;
    const max = capacity(choice, cart);
    const step = 'press flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-40';
    return (
        <div className="border-b border-[#E4E1D6] pb-2">
            <button type="button" onClick={edit} className="press flex w-full items-center gap-3 py-1 text-left">
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-[#13251A]">{p.name}</span>
                    <span className="block text-sm text-[#4B5A50]">{money(price)} c/u · Editar</span>
                </span>
                <span className="text-[15px] font-bold tabular-nums text-[#13251A]">{money(price * quantity)}</span>
            </button>
            <div className="flex items-center">
                <button type="button" aria-label={`${quantity === 1 ? 'Quitar' : 'Restar'} ${p.name}`} onClick={() => change(quantity - 1)} className={step} style={{ color }}>
                    {quantity === 1 ? <Trash2 className="h-5 w-5" aria-hidden="true" /> : <Minus className="h-5 w-5" aria-hidden="true" />}
                </button>
                <span className="min-w-6 text-center text-[15px] font-bold tabular-nums text-[#13251A]" aria-live="polite">{quantity}</span>
                <button type="button" aria-label={`Sumar ${p.name}`} disabled={quantity >= max} onClick={() => change(quantity + 1)} className={step} style={{ color }}>
                    <Plus className="h-5 w-5" aria-hidden="true" />
                </button>
                <span className="flex-1 text-right text-sm text-[#4B5A50]">{choice.available ? (quantity >= max ? 'Máximo disponible' : `Hasta ${max}`) : 'Costo manual'}</span>
            </div>
        </div>
    );
}

export function CounterSale({ initialProduct, data, close, restock, prepare, schedule, saved }: {
    initialProduct?: string; data: Workshop; close: () => void; restock: () => void; prepare: (recipe?: string) => void; schedule: () => void; saved: (quote: string) => void;
}) {
    const inventory = data.stock.inventoryMode !== 'off';
    const today = data.stock.today ?? todayEcuador();
    const options = useMemo(() => counterChoices(data.products, data.stock.lots, today), [data.products, data.stock.lots, today]);
    const canSchedule = orderEntry(data).kind === 'order';
    const initial = initialProduct ? options.find((o) => o.product.id === initialProduct && !o.product.recipe && (!o.product.stockOffer || o.units > 0)) : undefined;
    const [choice, pick] = useState<Choice | undefined>(initial);
    const [outside, toggle] = useState(initial ? !initial.available : !options.some((o) => o.units) && options.some((o) => !o.available && !o.product.stockOffer));
    const [cart, setCart] = useState<Line[]>([]);
    const [basket, openBasket] = useState(false);
    const color = palette(data.identity?.theme).color;
    const amount = cart.reduce((n, l) => n + l.price * l.quantity, 0);
    const units = cart.reduce((n, l) => n + l.quantity, 0);
    const used = cart.reduce((n, l) => n + (l.choice.available && !l.choice.product.stockOffer ? l.quantity * l.choice.product.portions : 0), 0);
    const resaleCount = cart.reduce((n, l) => n + (l.choice.product.stockOffer ? l.quantity : 0), 0);
    const deductions = [used ? portions(used) : '', resaleCount ? `${resaleCount}${resaleCount === 1 ? ' unidad comprada' : ' unidades compradas'}` : ''].filter(Boolean);
    const [count, setCount] = useState('1');
    const [price, setPrice] = useState(initial ? (initial.product.price / 100).toFixed(2) : '');
    const [cost, setCost] = useState('');
    const [method, pay] = useState<'cash' | 'transfer'>('cash');
    const [error, fail] = useState('');
    const [busy, wait] = useState(false);
    const pending = useRef(false);
    const product = choice?.product;
    const recipeEstimate = product && manualRecipeCost(data, product);
    const unit = product && saleUnit(product);
    const flexible = data.stock.inventoryMode === 'flexible';
    const manual = options.filter((o) => !o.product.stockOffer && (!o.available || (flexible && o.product.recipe))).map((o) => (o.available ? madeSeparately(o) : o));
    const items = outside ? manual : options.filter((o) => o.units);
    const partial = options.filter((o) => o.available && !o.units);
    const total = counterTotal(count, price);
    const balance = product && !choice?.available ? directBalance(count, price, cost, product.packaging) : null;

    function change(line: Line, review = false) {
        try {
            if (pending.current) return;
            const next = putLine(cart, line);
            setCart(next);
            if (!next.length) openBasket(false);
            else if (review) openBasket(true);
            pick(undefined);
            fail('');
        } catch (e) {
            fail((e as Error).message);
        }
    }
    function edit(c: Choice, quick = false) {
        if (pending.current) return;
        const prior = cart.find((l) => l.choice.product.id === c.product.id);
        if (prior && !!prior.choice.available !== !!c.available) {
            fail('Ya agregaste este producto con otro origen. Quítalo del carrito para cambiarlo.');
            return;
        }
        const unitPrice = prior?.price ?? c.product.price;
        if (quick && c.available) {
            change({ choice: c, quantity: (prior?.quantity ?? 0) + 1, price: unitPrice });
            return;
        }
        setCount(String(prior?.quantity ?? 1));
        setPrice((unitPrice / 100).toFixed(2));
        setCost(prior?.unitCost ? (prior.unitCost / 100).toFixed(2) : '');
        pick({ ...c, units: capacity(c, cart) });
        fail('');
    }
    async function back() {
        if (pending.current) return;
        fail('');
        if (choice) pick(undefined);
        else if (basket) openBasket(false);
        else if (!cart.length) close();
        else if (await somaConfirm({ title: '¿Descartar el carrito?', message: 'Se quitarán los productos de esta venta. Tu caja queda igual.', confirmText: 'Descartar', cancelText: 'Seguir vendiendo', danger: true })) close();
    }

    // El costo lo calcula el backend con el inventario real; se vuelve a pedir cada vez que cambia el carrito.
    const request = useMemo(() => (basket && !choice && cart.length ? { items: cartItems(cart), method, version: data.stock.version } : undefined), [basket, cart, choice, data.stock.version, method]);
    const [attempt, retry] = useState(0);
    const [estimate, setEstimate] = useState<{ request: typeof request; value?: CounterReview; error?: string }>();
    const preview = estimate?.request === request ? estimate?.value : undefined;
    const problem = estimate?.request === request ? estimate?.error : undefined;
    useEffect(() => {
        if (!request) return;
        let active = true;
        const timer = setTimeout(() => {
            counterCart({ ...request, confirm: false })
                .then((value) => { if (active) setEstimate({ request, value }); })
                .catch((e: Error) => { if (active) setEstimate({ request, error: e.message }); });
        }, 200);
        return () => { active = false; clearTimeout(timer); };
    }, [request, attempt]);

    async function submit() {
        if (!request || !preview || pending.current) return;
        pending.current = true;
        wait(true);
        fail('');
        try {
            const response = await counterCart({ ...request, confirm: true, expectedCost: preview.cost });
            if (!response.quote) throw new Error('Revisa el historial antes de repetir esta venta.');
            saved(response.quote);
        } catch (e) {
            fail(e instanceof Error ? e.message : 'Revisa el historial antes de repetir la venta.');
        } finally {
            pending.current = false;
            wait(false);
        }
    }
    async function sell() {
        if (!preview || pending.current) return;
        if (preview.profit >= 0) return void submit();
        if (await somaConfirm({ title: 'Vendes por debajo del costo', message: `Perderás ${money(-preview.profit)} en esta venta.`, confirmText: 'Vender con pérdida', cancelText: 'Ajustar precio', danger: true })) void submit();
    }

    return (
        <Sheet title="Vender ahora" onClose={() => void back()}>
            <div className="space-y-4">
                {choice && product && unit ? (
                    <>
                        <div className="space-y-1">
                            {choice.separate && <p className="text-[15px] font-bold text-[#13251A]">Preparado aparte · Las porciones registradas se conservan.</p>}
                            <Eyebrow>{choice.available ? 'Del inventario' : 'Venta directa'}</Eyebrow>
                            <p className="font-display text-xl font-extrabold text-[#13251A]">{product.name}</p>
                            <p className="text-[15px] text-[#4B5A50]">
                                {product.recipe ? `${portions(product.portions)} por ${unit.one}` : product.stockOffer ? 'Costo automático según tus compras' : `Precio y costo por ${unit.one}`}
                                {choice.available ? ` · Puedes vender hasta ${choice.units}` : ''}
                            </p>
                        </div>
                        <BrandField label={`¿Cuántas ${unit.many === 'productos' ? 'unidades' : unit.many} entregas?`} htmlFor="counter-count">
                            <input id="counter-count" inputMode="numeric" className={fieldClass} value={count} onFocus={(e) => e.target.select()} onChange={(e) => { setCount(e.target.value); fail(''); }} />
                        </BrandField>
                        <BrandField label={`Precio por ${unit.one} (USD)`} htmlFor="counter-price">
                            <MoneyInput id="counter-price" value={price} onFocus={(e) => e.target.select()} onChange={(e) => { setPrice(e.target.value); fail(''); }} />
                        </BrandField>
                        {!choice.available && (
                            <>
                                {recipeEstimate !== undefined && (
                                    <>
                                        <Small>Estimación por {unit.one} con tu receta y precios actuales, aprovechando toda la tanda. Puedes ajustarla.</Small>
                                        <ActionButton label={`Usar costo de mi receta · ${money(recipeEstimate)}`} variant="text" onClick={() => { setCost((recipeEstimate / 100).toFixed(2)); fail(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />
                                    </>
                                )}
                                <BrandField label={`Costo por ${unit.one} sin empaque (USD)`} htmlFor="counter-cost">
                                    <MoneyInput id="counter-cost" value={cost} onChange={(e) => { setCost(e.target.value); fail(''); }} />
                                </BrandField>
                                <Small>{product.recipe ? 'Incluye ingredientes y trabajo.' : 'Indica cuánto pagaste por una unidad, sin el empaque.'}{inventory ? ' Esta venta no descuenta existencias.' : ''}</Small>
                                {inventory && product.recipe && !cart.length && <ActionButton label="Preparar esta receta y descontar ingredientes" variant="text" onClick={() => prepare(product.recipe!)} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                            </>
                        )}
                        {!!product.packaging && <Small>SOMA suma {money(product.packaging)} de empaque al costo de cada {unit.one}.</Small>}
                        {balance && (
                            <div className="space-y-1 rounded-2xl bg-[#F6F5F0] p-3" aria-live="polite">
                                <Small>Venta {money(balance.sale)} · Costo total {money(balance.totalCost)}</Small>
                                <p className={`text-[15px] font-bold ${balance.profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>
                                    {balance.profit < 0 ? 'Perderías ' : balance.profit === 0 ? 'Cubres el costo exacto' : 'Te quedarían '}{balance.profit !== 0 ? money(Math.abs(balance.profit)) : ''}
                                </p>
                            </div>
                        )}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label={`Guardar en carrito${total === null ? '' : ` · ${money(total)}`}`} className="w-full" onClick={() => {
                            try {
                                const { quantity, price: unitPrice, unitCost } = counterInput(choice, count, price, cost, method, data.stock.version);
                                change({ choice, quantity, price: unitPrice, unitCost }, true);
                            } catch (e) {
                                fail((e as Error).message);
                            }
                        }} />
                        <ActionButton label="Volver sin cambios" variant="text" tone="muted" onClick={() => void back()} className="w-full" />
                    </>
                ) : basket ? (
                    <>
                        <div className="flex items-baseline gap-3">
                            <p className="flex-1 font-display text-xl font-extrabold text-[#13251A]">Tu carrito</p>
                            <p className="font-display text-xl font-extrabold tabular-nums" style={{ color }}>{money(amount)}</p>
                        </div>
                        {cart.map((l) => <CartRow key={l.choice.product.id} line={l} color={color} cart={cart} edit={() => edit(l.choice)} change={(quantity) => change({ ...l, quantity })} />)}
                        <ActionButton label="Agregar más productos" variant="text" onClick={() => void back()} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        <p className="text-[15px] font-bold text-[#13251A]">¿Cómo te pagaron?</p>
                        <Segmented label="Forma de pago" value={method} onChange={(v) => { if (!pending.current) pay(v); }} options={[{ label: 'Efectivo', value: 'cash' }, { label: 'Transferencia', value: 'transfer' }]} />
                        {preview && (
                            <div className="space-y-1" aria-live="polite">
                                <p className={`text-[15px] font-bold ${preview.profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>Costo {money(preview.cost)} · {preview.profit < 0 ? 'Pérdida' : 'Ganancia'} {money(Math.abs(preview.profit))}</p>
                                {!!preview.packaging && <Small>Incluye {money(preview.packaging)} de empaque.</Small>}
                                <Small>{deductions.length ? `Se descontarán ${deductions.join(' y ')} del inventario.` : inventory ? 'El inventario queda igual.' : ''} Registra la venta solo si ya cobraste y entregaste todo.</Small>
                            </div>
                        )}
                        {(problem || error) && <InlineNotice error>{problem || error}</InlineNotice>}
                        {problem ? (
                            <ActionButton label="Recalcular" variant="text" onClick={() => { setEstimate(undefined); retry((n) => n + 1); }} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        ) : (
                            <ActionButton busy={busy} disabled={!preview} className="w-full" onClick={() => void sell()}
                                label={!preview ? 'Calculando costo…' : preview.profit < 0 ? 'Revisar pérdida' : `Registrar venta · ${money(preview.sale)}`} />
                        )}
                    </>
                ) : (
                    <>
                        <div className="space-y-1">
                            <Eyebrow>{outside ? 'Venta directa' : 'Listo para vender'}</Eyebrow>
                            <p className="text-[15px] text-[#4B5A50]">
                                {outside
                                    ? `Usa el costo de tu receta o escribe el costo por unidad.${inventory ? ' Esta venta no descuenta existencias.' : ''}`
                                    : items.length ? 'Toca un producto para sumar una unidad. Puedes ajustar el precio en el carrito.' : 'Aún no hay productos listos para entregar.'}
                            </p>
                        </div>
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        {inventory && !cart.length && !!data.recipes.length && !options.some((o) => o.units) && <ActionButton label="Preparar con mis ingredientes" variant="text" onClick={() => prepare()} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                        <CounterGrid key={String(outside)} items={items} cart={cart} color={color} add={(c) => edit(c, true)} />
                        {!outside && partial.map((o) => <Small key={o.product.id}>{o.product.name} · Hay {portions(o.available)} y necesitas {o.product.portions}.</Small>)}
                        {!cart.length && options.some((o) => o.product.stockOffer && !o.units) && (
                            <>
                                <Small>Sin unidades disponibles · {options.filter((o) => o.product.stockOffer && !o.units).slice(0, 3).map((o) => o.product.name).join(', ')}</Small>
                                <ActionButton label="Registrar compra" variant="text" onClick={restock} className="w-full rounded-2xl bg-[#F6F5F0]" />
                            </>
                        )}
                        {manual.length > 0 && options.some((o) => o.available) && (
                            <ActionButton label={outside ? 'Volver al inventario' : flexible ? 'Lo preparé aparte · Sin descontar' : 'Ver productos con costo manual'} variant="text" onClick={() => { toggle(!outside); fail(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        )}
                        {!cart.length && canSchedule && <ActionButton label="Tomar pedido para después" variant="text" onClick={schedule} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                        {cart.length > 0 && (
                            <div className="sticky bottom-0 -mx-1 bg-white px-1 pb-1 pt-2">
                                <ActionButton label={`Ver carrito (${units}) · ${money(amount)}`} onClick={() => { fail(''); openBasket(true); }} className="w-full" />
                            </div>
                        )}
                    </>
                )}
            </div>
        </Sheet>
    );
}
