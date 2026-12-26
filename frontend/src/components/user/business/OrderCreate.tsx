"use client";

import { useMemo, useRef, useState } from 'react';
import { ChevronRight, UserPlus } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, fieldClass, textareaClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Segmented, Sheet } from '@/components/user/panel/ui';
import { todayEcuador } from '@/lib/business/format';
import { latest, money, portions, type Product, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { earlierSlot, laterDelivery, overlaps, previewSlot, startsInPast, unusedQuotes, when, type Order } from '@/lib/business/orders';
import type { Inquiry } from '@/lib/business/catalog';
import { createOrder, moveOrder, saveCustomer } from './businessApi';
import { AmountRow } from './FinancialSummary';
import { ItemInitial } from './ItemInitial';
import { SearchField } from './SuppliesPanel';

// Crear un pedido desde una cotización y reprogramarlo, con las reglas de la app
// (mobile/src/business/OrderStart.tsx y los modos «create», «customer» y «move» de OrderSheet.tsx):
// la franja de producción se calcula con lib/business/orders.ts y el backend la vuelve a comprobar.

export type SavedQuote = Workshop['quotes'][number];

function Option({ name, detail, price, choose }: { name: string; detail: string; price: string; choose: () => void }) {
    return (
        <li>
            <button type="button" onClick={choose} className="press flex min-h-[72px] w-full items-center gap-3 border-b border-[#E4E1D6] py-3 text-left">
                <ItemInitial name={name} prepared />
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-[#13251A]">{name}</span>
                    <span className="block text-sm text-[#4B5A50]">{detail}</span>
                    <span className="block text-[15px] font-bold text-[#1E4D2B]">{price}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
            </button>
        </li>
    );
}

/** «Nuevo pedido»: desde un producto con receta (se cotiza primero) o desde una cotización sin pedido. */
export function OrderStart({ data, close, manage, selectProduct, selectQuote }: {
    data: Workshop; close: () => void; manage: () => void; selectProduct: (p: Product) => void; selectQuote: (q: SavedQuote) => void;
}) {
    const ready = useMemo(() => latest(data.products).filter((p) => p.recipe), [data.products]);
    const quotes = useMemo(() => unusedQuotes(data), [data]);
    const [mode, select] = useState<'products' | 'quotes'>(ready.length || !quotes.length ? 'products' : 'quotes');
    const [query, setQuery] = useState('');
    const q = normalize(query.trim());
    const products = ready.filter((p) => !q || normalize(p.name).includes(q));
    const saved = quotes.filter((x) => !q || normalize(x.snapshot.product.name).includes(q));
    return (
        <Sheet title="Nuevo pedido" onClose={close}>
            <div className="space-y-4">
                <Segmented label="Empezar desde" value={mode} onChange={(m) => { select(m); setQuery(''); }} options={[{ value: 'products', label: 'Productos' }, { value: 'quotes', label: 'Cotizaciones' }]} />
                {mode === 'products' ? (
                    <>
                        <p className="text-[15px] text-[#4B5A50]">{ready.length ? 'Elige un producto para calcular el precio y el tiempo de preparación.' : 'Para cotizar necesitas un producto con receta.'}</p>
                        {ready.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar producto" />}
                        <ul>
                            {products.map((p) => <Option key={p.id} name={p.name} detail={`${portions(p.portions)} por producto`} price={money(p.price)} choose={() => selectProduct(p)} />)}
                        </ul>
                        <ActionButton label="Gestionar productos" variant="text" onClick={manage} className="w-full rounded-2xl bg-[#F6F5F0]" />
                    </>
                ) : (
                    <>
                        <p className="text-[15px] text-[#4B5A50]">{quotes.length ? 'Cotizaciones recientes sin pedido. Se conservan los precios guardados.' : 'No hay cotizaciones disponibles entre las últimas 50. Puedes empezar desde Productos.'}</p>
                        {quotes.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar cotización" />}
                        <ul>
                            {saved.map((x) => (
                                <Option key={x.id} name={x.snapshot.product.name}
                                    detail={`${new Date(x.created_at).toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' })} · ${x.snapshot.minutes} min`}
                                    price={`${x.snapshot.quantity} × ${money(x.snapshot.price)} · ${money(x.snapshot.sale)}`} choose={() => selectQuote(x)} />
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </Sheet>
    );
}

type Review = { title: string; message: string; details: [string, string][]; note?: string; send: () => Promise<unknown> };

/** Cliente y entrega de una cotización nueva (`quote`) o nueva fecha de un pedido confirmado (`order`). */
export function OrderSchedule({ data, quote, order, request, close, saved }: {
    data: Workshop; quote?: SavedQuote; order?: Order; request?: Inquiry; close: () => void; saved: () => void;
}) {
    const today = todayEcuador();
    const [customers, setCustomers] = useState(data.customers);
    const [customer, setCustomer] = useState('');
    const [adding, setAdding] = useState(false);
    const [name, setName] = useState(request?.name ?? '');
    const [phone, setPhone] = useState(request?.phone ?? '');
    const [search, setSearch] = useState('');
    const [day, setDay] = useState(order?.delivery.slice(0, 10) ?? request?.delivery.slice(0, 10) ?? today);
    const [hour, setHour] = useState(order?.delivery.slice(11) ?? request?.delivery.slice(11) ?? '');
    const [buffer, setBuffer] = useState(String(order?.buffer ?? 0));
    const [notes, setNotes] = useState(request?.notes ?? '');
    const [attempted, setAttempted] = useState(false);
    const [review, setReview] = useState<Review | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const top = useRef<HTMLDivElement>(null);
    const q = quote?.snapshot;
    const selected = customers.find((c) => c.id === (order?.customer ?? customer));
    const product = q ? `${q.quantity} × ${q.product.name}` : order ? `${order.quantity} × ${order.product}` : '';
    const minutes = order ? (Date.parse(order.finishes + ':00Z') - Date.parse(order.starts + ':00Z')) / 60000 : q?.minutes ?? 0;
    const slot = previewSlot(day, hour, minutes, buffer);
    const conflict = slot ? data.orders.find((o) => o.quote !== order?.quote && overlaps(slot, o)) : undefined;
    const past = !!slot && startsInPast(slot);
    // Un día bloqueado en la tienda impide las entregas web; un pedido manual solo avisa.
    const closed = !!data.closedDays?.includes(day);
    const blocked = closed && !!(request || order?.webRequest);
    const suggested = slot && conflict && !past ? earlierSlot(slot, data.orders, order?.quote) : null;
    const alternative = slot && (past || conflict) && !suggested ? laterDelivery(slot, data.orders, order?.quote) : null;
    const invalidBuffer = !/^\d+$/.test(buffer) || Number(buffer) > 1440;
    const s = normalize(search.trim());
    const listed = customers.filter((c) => !s || normalize(`${c.name} ${c.phone}`).includes(s));

    async function back() {
        if (review) return setReview(null);
        if (adding) { setAdding(false); setError(''); return; }
        const touched = order
            ? day !== order.delivery.slice(0, 10) || hour !== order.delivery.slice(11) || buffer !== String(order.buffer)
            : !!customer || hour !== (request?.delivery.slice(11) ?? '') || day !== (request?.delivery.slice(0, 10) ?? today) || buffer !== '0' || notes !== (request?.notes ?? '');
        if (touched && !(await somaConfirm(order
            ? { title: '¿Descartar los cambios?', message: 'El pedido conserva su fecha de entrega.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', danger: true }
            : { title: '¿Salir del pedido?', message: 'Se conservará la cotización. Perderás la selección del cliente y los cambios de entrega.', confirmText: 'Descartar pedido', cancelText: 'Seguir editando', danger: true }))) return;
        close();
    }
    async function addCustomer() {
        const digits = phone.replace(/[\s()-]/g, '');
        if (!/^(?:[+]?[0-9]{7,15})?$/.test(digits)) return setError('Revisa el teléfono (7 a 15 dígitos).');
        setBusy(true);
        setError('');
        try {
            const { id } = await saveCustomer({ name: name.trim(), phone: digits });
            setCustomers([...customers, { id, name: name.trim(), phone: digits }]);
            setCustomer(id);
            setName('');
            setPhone('');
            setAdding(false);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    function schedule() {
        setAttempted(true);
        setError('');
        if (!selected) return top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (!slot) return document.getElementById(invalidBuffer ? 'order-buffer' : 'order-hour')?.focus();
        if (blocked) return setError('Elige otra fecha para este pedido web.');
        if (past || conflict) return setError('Revisa el horario de producción antes de continuar.');
        const details: [string, string][] = [
            ['Inicio de producción', when(slot.starts)],
            ['Fin de producción', when(slot.finishes)],
            ['Entrega', when(slot.delivery)],
            ...(!order && notes.trim() ? [['Indicaciones', notes.trim()] as [string, string]] : []),
            ['Total', money(q?.sale ?? order!.sale)],
        ];
        const common = { delivery: slot.delivery, buffer: Number(buffer) };
        setReview(order
            ? { title: 'Reprogramar pedido', message: `${selected.name} · ${product}`, details, send: () => moveOrder({ ...common, quote: order.quote, previous: order.delivery, previousBuffer: order.buffer }) }
            : { title: 'Confirmar pedido', message: `${selected.name} · ${product}`, details, note: 'Se reservará la franja. Los cobros se registran aparte.', send: () => createOrder({ ...common, quote: quote!.id, inquiry: request?.id, customer, notes }) });
    }
    async function send() {
        if (!review || busy) return;
        setBusy(true);
        setError('');
        try {
            await review.send();
            saved();
        } catch (e) {
            setError((e as Error).message);
            setBusy(false);
        }
    }

    if (review) {
        return (
            <Sheet title={review.title} onClose={() => void back()}>
                <div className="space-y-4">
                    <p className="text-[15px] font-bold text-[#13251A]">{review.message}</p>
                    <Card className="space-y-2">
                        {review.details.map(([label, value], i) => (
                            i === review.details.length - 1
                                ? <p key={label} className="flex flex-wrap justify-between gap-x-3 border-t border-[#E4E1D6] pt-2"><span className="text-[15px] text-[#4B5A50]">{label}</span><span className="font-display text-xl font-extrabold tabular-nums text-[#13251A]">{value}</span></p>
                                : <AmountRow key={label} label={label} value={value} />
                        ))}
                    </Card>
                    {review.note && <p className="text-sm text-[#4B5A50]">{review.note}</p>}
                    {error && <InlineNotice error>{error}</InlineNotice>}
                    <ActionButton label={review.title} busy={busy} onClick={send} className="w-full" />
                    <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={() => { setReview(null); setError(''); }} className="w-full" />
                </div>
            </Sheet>
        );
    }
    if (adding) {
        return (
            <Sheet title="Nuevo cliente" onClose={() => void back()}>
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void addCustomer(); }}>
                    <p className="-mt-2 text-sm text-[#4B5A50]">{data.shop.name}</p>
                    <BrandField label="Nombre del cliente" htmlFor="customer-name">
                        <input id="customer-name" className={fieldClass} maxLength={90} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} />
                    </BrandField>
                    <BrandField label="Teléfono (opcional)" htmlFor="customer-phone">
                        <input id="customer-phone" className={fieldClass} type="tel" inputMode="tel" maxLength={20} value={phone} onChange={(e) => { setPhone(e.target.value); setError(''); }} />
                    </BrandField>
                    {error && <InlineNotice error>{error}</InlineNotice>}
                    <ActionButton type="submit" label="Guardar cliente" busy={busy} disabled={!name.trim()} className="w-full" />
                    <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={() => { setAdding(false); setError(''); }} className="w-full" />
                </form>
            </Sheet>
        );
    }
    return (
        <Sheet title={order ? 'Reprogramar' : 'Cliente y entrega'} onClose={() => void back()}>
            <div ref={top} className="space-y-4">
                {order && <p className="-mt-2 text-sm text-[#4B5A50]">{selected?.name} · {product}</p>}
                {q && quote && (
                    <>
                        <div className="flex items-center gap-3">
                            <ItemInitial name={q.product.name} prepared />
                            <div className="min-w-0 flex-1">
                                <p className="text-[15px] font-bold text-[#13251A]">{product}</p>
                                <p className="text-sm text-[#4B5A50]">{minutes} min de producción</p>
                            </div>
                            <p className="shrink-0 text-[15px] font-bold tabular-nums text-[#13251A]">{money(q.sale)}</p>
                        </div>
                        {q.simulation && <p className="text-sm text-[#4B5A50]">Cotización guardada · {q.quantity} × {money(q.price)}{q.simulation.discount ? ` · Descuento del ${q.simulation.discount} % incluido` : ''}</p>}
                        {q.profit < 0 && <p className="text-[15px] font-bold text-[#B42318]">Pérdida prevista de {money(-q.profit)}</p>}
                        {request && (
                            <Card className="space-y-1">
                                <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">Solicitud web</p>
                                <p className="text-[15px] font-bold text-[#13251A]">{request.name} · {request.phone}</p>
                                <p className="text-[15px] text-[#13251A]">Costo previsto {money(q.cost)} · Resultado {money(q.profit)}</p>
                                <p className="text-sm text-[#4B5A50]">El enlace de {request.name} mostrará el estado y la fecha de este pedido. Verifica que el cliente sea el correcto.</p>
                            </Card>
                        )}
                        <fieldset className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <legend className="text-[15px] font-bold text-[#13251A]">Cliente</legend>
                                <ActionButton label="Nuevo cliente" variant="text" icon={<UserPlus className="h-5 w-5" aria-hidden="true" />} onClick={() => { setAdding(true); setError(''); }} />
                            </div>
                            {attempted && !selected && <p role="alert" className="text-[15px] font-bold text-[#B42318]">Elige un cliente o crea uno.</p>}
                            {customers.length > 5 && <SearchField value={search} onChange={setSearch} label="Buscar cliente o teléfono" />}
                            {!customers.length && <p className="text-[15px] text-[#4B5A50]">Todavía no tienes clientes. Crea el primero.</p>}
                            <div className="max-h-64 space-y-1.5 overflow-y-auto">
                                {listed.map((c) => (
                                    <label key={c.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 text-[15px] ${customer === c.id ? 'bg-[#1E4D2B] font-bold text-white' : 'bg-[#F6F5F0] text-[#13251A]'}`}>
                                        <input type="radio" name="order-customer" className="sr-only" checked={customer === c.id} onChange={() => setCustomer(c.id)} />
                                        <span>{c.name}{c.phone ? ` · ${c.phone}` : ''}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    </>
                )}
                <BrandField label="Entrega · Ecuador continental" htmlFor="order-day">
                    <input id="order-day" type="date" className={fieldClass} min={today} value={day} onChange={(e) => { setDay(e.target.value); setError(''); }} />
                </BrandField>
                {closed && <p role="alert" className="text-[15px] font-bold text-[#B42318]">{blocked ? 'Este día está bloqueado para entregas web. Elige otra fecha.' : 'Este día está bloqueado en tu tienda. Confirma tu disponibilidad antes de aceptar este pedido manual.'}</p>}
                <div className="grid grid-cols-2 gap-3">
                    <BrandField label="Hora (24 h)" htmlFor="order-hour">
                        <input id="order-hour" className={fieldClass} inputMode="numeric" autoComplete="off" placeholder="16:30 o 1630" maxLength={5} value={hour}
                            aria-invalid={(attempted && !slot && !invalidBuffer) || undefined}
                            onChange={(e) => { setHour(e.target.value.replace(/^(\d{2})(\d{2})$/, '$1:$2')); setError(''); }} />
                    </BrandField>
                    <BrandField label="Pausa (min)" htmlFor="order-buffer">
                        <input id="order-buffer" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={4} value={buffer}
                            aria-invalid={(attempted && invalidBuffer) || undefined} onFocus={(e) => e.target.select()}
                            onChange={(e) => { setBuffer(e.target.value); setError(''); }} />
                    </BrandField>
                </div>
                <p className="text-sm text-[#4B5A50]">La pausa incluye espera y traslado entre producción y entrega.</p>
                {attempted && !slot && <p role="alert" className="text-[15px] font-bold text-[#B42318]">{invalidBuffer ? 'Usa de 0 a 1440 minutos de pausa.' : 'Escribe una hora válida, por ejemplo 16:30 o 1630.'}</p>}
                {slot && (
                    <div className="space-y-2 border-t border-[#E4E1D6] pt-3">
                        <AmountRow label="Inicio de producción" value={when(slot.starts)} />
                        <AmountRow label="Fin de producción" value={when(slot.finishes)} />
                        {past ? <p role="alert" className="text-[15px] font-bold text-[#B42318]">La producción tendría que empezar en el pasado. Elige una entrega posterior.</p>
                            : conflict && <p role="alert" className="text-[15px] font-bold text-[#B42318]">Coincide con {conflict.product} de {when(conflict.starts)} a {when(conflict.finishes)}.</p>}
                        {suggested && <ActionButton label={`Empezar antes · ${when(suggested.start)}`} variant="text" onClick={() => { setBuffer(String(suggested.buffer)); setError(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                        {alternative && <ActionButton label={`Entregar el ${when(alternative)}`} variant="text" onClick={() => { setDay(alternative.slice(0, 10)); setHour(alternative.slice(11)); setError(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                    </div>
                )}
                {quote && (
                    <BrandField label="Entrega, dirección o indicaciones" htmlFor="order-notes">
                        <textarea id="order-notes" className={textareaClass} rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </BrandField>
                )}
                {error && <InlineNotice error>{error}</InlineNotice>}
                <ActionButton label="Revisar pedido" disabled={!!conflict || past || blocked} onClick={schedule} className="w-full" />
                <ActionButton label="Volver" variant="text" tone="muted" onClick={() => void back()} className="w-full" />
            </div>
        </Sheet>
    );
}
