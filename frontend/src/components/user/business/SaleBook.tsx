"use client";

import { useRef, useState } from 'react';
import { ImageUp, X } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Segmented, Sheet } from '@/components/user/panel/ui';
import type { Inquiry } from '@/lib/business/catalog';
import { todayEcuador } from '@/lib/business/format';
import { money, numberField, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { earlierSlot, laterDelivery, overlaps, previewSlot, startsInPast, when } from '@/lib/business/orders';
import { saleBook } from './businessApi';
import { AmountRow } from './FinancialSummary';
import { proofBase64 } from './proof';
import { SearchField } from './SuppliesPanel';

// Confirmar una solicitud web de varios productos como UNA venta, como el borrador de
// mobile/src/business/SaleSheet.tsx: cliente (uno existente o el de la solicitud), una sola entrega
// con todas las tandas seguidas, descuento sobre el total y anticipo opcional. El backend
// (`sale-book`) vuelve a calcular la franja y rechaza si algo cambió.

const cents = (value: string, label: string, max: number) => numberField(value || '0', label, true, 0, max);

export function SaleBook({ data, cart, lines, request, close, saved }: {
    data: Workshop; cart: string; lines: Workshop['quotes']; request: Inquiry; close: () => void; saved: () => Promise<unknown>;
}) {
    const today = todayEcuador();
    const [customer, pick] = useState('');
    const [search, setSearch] = useState('');
    const [day, setDay] = useState(request.delivery.slice(0, 10));
    const [hour, setHour] = useState(request.delivery.slice(11));
    const [buffer, setBuffer] = useState('0');
    const [discount, setDiscount] = useState('');
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
    const [reference, setReference] = useState('');
    const [proof, setProof] = useState<string>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);

    const original = lines.reduce((sum, q) => sum + q.snapshot.sale, 0);
    const predicted = lines.reduce((sum, q) => sum + q.snapshot.cost, 0);
    const minutes = lines.reduce((sum, q) => sum + q.snapshot.minutes, 0);
    let net: number | undefined;
    try { net = original - cents(discount, 'Descuento', original); } catch { net = undefined; }
    const slot = previewSlot(day, hour, minutes, buffer);
    const blocked = !!data.closedDays?.includes(day);
    const conflict = slot ? data.orders.find((o) => overlaps(slot, o)) : undefined;
    const past = !!slot && startsInPast(slot);
    const suggested = slot && conflict && !past ? earlierSlot(slot, data.orders) : null;
    const alternative = slot && (past || conflict) && !suggested ? laterDelivery(slot, data.orders) : null;
    const s = normalize(search.trim());
    const listed = data.customers.filter((c) => !s || normalize(`${c.name} ${c.phone}`).includes(s));
    const chosen = customer === 'new' ? `${request.name} (nuevo)` : data.customers.find((c) => c.id === customer)?.name;

    async function leave() {
        if (busy) return;
        if (await somaConfirm({ title: '¿Salir de la venta?', message: 'La solicitud seguirá en la bandeja.', confirmText: 'Salir', cancelText: 'Seguir revisando' })) close();
    }
    async function attach(file: File | undefined) {
        if (!file) return;
        setError('');
        try { setProof(await proofBase64(file)); } catch (e) { setError((e as Error).message); }
        if (fileRef.current) fileRef.current.value = '';
    }
    async function review() {
        setError('');
        let reduction: number, advance: number;
        try {
            reduction = cents(discount, 'Descuento', original);
            advance = cents(amount, 'Anticipo recibido', original - reduction);
            if (!advance && (proof || reference.trim())) throw new Error('Indica el importe del anticipo.');
            if (!customer) throw new Error('Selecciona un cliente o crea el contacto de la solicitud.');
            if (!slot || blocked || conflict || past) throw new Error(blocked ? 'Este día está bloqueado para entregas web. Elige otra fecha.' : 'Revisa la entrega y el tiempo de producción.');
        } catch (e) {
            setError((e as Error).message);
            return;
        }
        const total = original - reduction;
        const loss = total < predicted;
        const title = loss ? 'Confirmar con pérdida' : 'Confirmar venta';
        const rows = [
            `${chosen} · ${lines.length} ${lines.length === 1 ? 'producto' : 'productos'}`,
            `Entrega: ${when(slot.delivery)}`,
            `Descuento: ${money(reduction)}`,
            `Total: ${money(total)}`,
            ...(advance ? [`Anticipo recibido: ${money(advance)}`, `Medio de pago: ${method === 'cash' ? 'Efectivo' : 'Transferencia'}`, ...(proof ? ['Comprobante: adjunto'] : [])] : []),
            `Por cobrar: ${money(total - advance)}`,
            loss ? `Pérdida prevista: ${money(predicted - total)}` : `Resultado previsto: ${money(total - predicted)}`,
            '',
            'Se reservarán todas las tandas.',
        ];
        if (!(await somaConfirm({ title, message: rows.join('\n'), confirmText: title, cancelText: 'Volver', danger: loss }))) return;
        setBusy(true);
        try {
            await saleBook({
                cart, customer, delivery: slot.delivery, buffer: Number(buffer), discount: reduction, quotes: lines.map((q) => q.id),
                advance: advance ? { cents: advance, method, reference: reference.trim(), proof } : undefined,
            });
            await saved();
        } catch (e) {
            setError((e as Error).message);
            setBusy(false);
        }
    }

    return (
        <Sheet title="Venta completa" onClose={() => void leave()}>
            <div className="space-y-4">
                <p className="-mt-2 text-sm text-[#4B5A50]">{request.name}</p>
                <Card className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">Solicitud web · {request.phone}</p>
                    {lines.map((q) => <AmountRow key={q.id} label={`${q.snapshot.quantity} × ${q.snapshot.product.name}`} value={money(q.snapshot.sale)} />)}
                    {!!request.notes && <p className="text-sm text-[#4B5A50]">{request.notes}</p>}
                    <div className="border-t border-[#E4E1D6] pt-2">
                        <AmountRow label="Costo previsto" value={money(predicted)} />
                        {net !== undefined && (net < predicted
                            ? <p className="text-[15px] font-bold text-[#B42318]">Pérdida prevista · {money(predicted - net)}</p>
                            : <p className="text-[15px] font-bold text-[#13251A]">Resultado previsto · {money(net - predicted)}</p>)}
                    </div>
                </Card>
                <BrandField label={`Descuento sobre ${money(original)} (opcional)`} htmlFor="book-discount">
                    <MoneyInput id="book-discount" value={discount} placeholder="0.00" onChange={(e) => { setDiscount(e.target.value); setError(''); }} />
                </BrandField>
                {net !== undefined && <p className="font-display text-xl font-extrabold tabular-nums text-[#13251A]">Total {money(net)}</p>}
                <fieldset className="min-w-0 space-y-2">
                    <legend className="mb-2 text-[15px] font-bold text-[#13251A]">Cliente</legend>
                    {data.customers.length > 5 && <SearchField value={search} onChange={setSearch} label="Buscar cliente o teléfono" />}
                    <div className="max-h-64 space-y-1.5 overflow-y-auto">
                        {[{ id: 'new', label: `Crear · ${request.name}` }, ...listed.map((c) => ({ id: c.id, label: c.name + (c.phone ? ` · ${c.phone}` : '') }))].map((c) => (
                            <label key={c.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 text-[15px] ${customer === c.id ? 'bg-[#1E4D2B] font-bold text-white' : 'bg-[#F6F5F0] text-[#13251A]'}`}>
                                <input type="radio" name="book-customer" className="sr-only" checked={customer === c.id} onChange={() => { pick(c.id); setError(''); }} />
                                <span>{c.label}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>
                <BrandField label="Entrega · Ecuador continental" htmlFor="book-day">
                    <input id="book-day" type="date" className={fieldClass} min={today} value={day} onChange={(e) => { setDay(e.target.value); setError(''); }} />
                </BrandField>
                {blocked && <p role="alert" className="text-[15px] font-bold text-[#B42318]">Este día está bloqueado para entregas web. Elige otra fecha.</p>}
                <div className="grid grid-cols-2 gap-3">
                    <BrandField label="Hora (24 h)" htmlFor="book-hour">
                        <input id="book-hour" className={fieldClass} inputMode="numeric" autoComplete="off" placeholder="16:30" maxLength={5} value={hour}
                            onChange={(e) => { setHour(e.target.value.replace(/^(\d{2})(\d{2})$/, '$1:$2')); setError(''); }} />
                    </BrandField>
                    <BrandField label="Pausa (min)" htmlFor="book-buffer">
                        <input id="book-buffer" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={4} value={buffer} onFocus={(e) => e.target.select()} onChange={(e) => { setBuffer(e.target.value); setError(''); }} />
                    </BrandField>
                </div>
                <p className="text-sm text-[#4B5A50]">{minutes} min de producción para todos los productos, uno tras otro.</p>
                {slot && (
                    <div className="space-y-2 border-t border-[#E4E1D6] pt-3">
                        <AmountRow label="Inicio de producción" value={when(slot.starts)} />
                        <AmountRow label="Fin de producción" value={when(slot.finishes)} />
                        {past ? <p role="alert" className="text-[15px] font-bold text-[#B42318]">La producción tendría que empezar en el pasado. Elige una entrega posterior.</p>
                            : conflict && <p role="alert" className="text-[15px] font-bold text-[#B42318]">Coincide con {conflict.product} de {when(conflict.starts)} a {when(conflict.finishes)}.</p>}
                        {suggested && <ActionButton label={`Empezar antes · ${when(suggested.start)}`} variant="text" onClick={() => setBuffer(String(suggested.buffer))} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                        {alternative && <ActionButton label={`Entregar el ${when(alternative)}`} variant="text" onClick={() => { setDay(alternative.slice(0, 10)); setHour(alternative.slice(11)); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                    </div>
                )}
                <div className="space-y-3 rounded-[22px] bg-[#F6F5F0] p-4">
                    <BrandField label="Anticipo recibido (opcional)" htmlFor="book-advance">
                        <MoneyInput id="book-advance" value={amount} placeholder="0.00" onChange={(e) => { setAmount(e.target.value); setError(''); }} />
                    </BrandField>
                    {!!amount && (
                        <>
                            <Segmented label="Medio de pago" value={method} onChange={setMethod} options={[{ value: 'cash', label: 'Efectivo' }, { value: 'transfer', label: 'Transferencia' }]} />
                            <BrandField label="Referencia (opcional)" htmlFor="book-reference">
                                <input id="book-reference" className={fieldClass} maxLength={100} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
                            </BrandField>
                            {proof ? (
                                <div className="relative">
                                    {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local en base64 */}
                                    <img src={`data:image/jpeg;base64,${proof}`} alt="Comprobante adjunto" className="max-h-48 w-full rounded-2xl bg-white object-contain" />
                                    <button type="button" aria-label="Quitar comprobante" onClick={() => setProof(undefined)} className="press absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-[#13251A] shadow"><X className="h-5 w-5" aria-hidden="true" /></button>
                                </div>
                            ) : (
                                <>
                                    <input ref={fileRef} type="file" accept="image/*" className="sr-only" id="book-proof" onChange={(e) => void attach(e.target.files?.[0])} />
                                    <label htmlFor="book-proof" className="press flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[#7B887D] bg-white px-4 font-display text-base font-bold text-[#1E4D2B]">
                                        <ImageUp className="h-5 w-5" aria-hidden="true" /> Adjuntar comprobante
                                    </label>
                                </>
                            )}
                        </>
                    )}
                    <p className="text-sm text-[#4B5A50]">Registra solo dinero que ya recibiste.</p>
                </div>
                {error && <InlineNotice error>{error}</InlineNotice>}
                <ActionButton label="Revisar venta" busy={busy} disabled={blocked || !!conflict || past} onClick={() => void review()} className="w-full" />
                <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={() => void leave()} className="w-full" />
            </div>
        </Sheet>
    );
}
