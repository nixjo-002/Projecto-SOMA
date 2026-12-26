"use client";

import { useRef, useState } from 'react';
import { ChevronRight, Copy, ImageUp, X } from 'lucide-react';
import { ActionButton, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Segmented, Sheet } from '@/components/user/panel/ui';
import { money, numberField, type Workshop } from '@/lib/business/model';
import { labels, when } from '@/lib/business/orders';
import { paymentReceipt, saleTotals, type Payment } from '@/lib/business/sales';
import { salePayment, saleProof, saleStatus } from './businessApi';
import { proofBase64 } from './proof';
import { PaymentAgreement } from './PaymentAgreement';
import { todayEcuador } from '@/lib/business/format';

// Venta de varios productos, con las reglas de la app (mobile/src/business/SaleSheet.tsx): se cobra,
// se devuelve, se entrega y se cancela ENTERA; cada producto se prepara por su lado («Ver
// preparación»). Si los cobros que ve la pantalla no suman lo recibido, no deja operar.

type Mode = 'detail' | 'pay' | 'refund';
type Props = { cart: string; data: Workshop; close: () => void; saved: () => Promise<unknown>; openLine: (quote: string) => void };

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
    return (
        <p className={`flex flex-wrap justify-between gap-x-3 ${strong ? 'font-display text-lg font-extrabold text-[#13251A]' : 'text-[15px]'}`}>
            <span className={strong ? '' : 'text-[#4B5A50]'}>{label}</span>
            <span className={`tabular-nums ${strong ? '' : 'font-bold text-[#13251A]'}`}>{value}</span>
        </p>
    );
}

export function SalePanel({ cart, data, close, saved, openLine }: Props) {
    const [mode, setMode] = useState<Mode>('detail');
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
    const [reference, setReference] = useState('');
    const [proof, setProof] = useState<string>();
    const [receipt, setReceipt] = useState<string>();
    const [image, setImage] = useState<string>();
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const sending = useRef(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const lines = data.orders.filter((l) => l.cart === cart).sort((a, b) => a.starts.localeCompare(b.starts));
    const total = saleTotals(lines);
    const entries = (data.salePayments ?? []).filter((e) => e.cart === cart);
    const customer = data.customers.find((c) => c.id === lines[0]?.customer)?.name ?? 'Venta';
    const refund = mode === 'refund';
    const limit = refund ? total.received : total.due;
    const label = refund ? 'Devolución' : 'Cobro';
    const consistent = entries.reduce((n, e) => n + e.cents, 0) === total.received;

    async function run(action: () => Promise<unknown>, after?: () => void) {
        if (sending.current) return;
        sending.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
            after?.();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo completar la operación.');
        } finally {
            sending.current = false;
            setBusy(false);
        }
    }

    function back() {
        if (receipt || image) { setReceipt(undefined); setImage(undefined); setCopied(false); return; }
        if (mode === 'detail') { close(); return; }
        setAmount(''); setReference(''); setProof(undefined); setError(''); setMode('detail');
    }

    async function commit(title: string, message: string, action: () => Promise<unknown>, danger = false) {
        const ok = await somaConfirm({ title, message, confirmText: title, danger });
        if (!ok) return;
        await run(async () => { await action(); await saved(); }, back);
    }

    async function review() {
        let cents: number;
        try {
            cents = numberField(amount || '0', label, true, 0, 100000000000);
            if (!cents) throw new Error('Indica el importe del movimiento.');
            if (cents > limit) throw new Error(`El máximo es ${money(limit)}.`);
        } catch (e) {
            setError((e as Error).message);
            return;
        }
        const payment = { cents: refund ? -cents : cents, method, reference: reference.trim(), proof };
        await commit(
            refund ? 'Registrar devolución' : 'Registrar cobro',
            `${customer}\n${label}: ${money(cents)}\nMedio de pago: ${method === 'cash' ? 'Efectivo' : 'Transferencia'}${proof ? '\nComprobante: adjunto' : ''}\nSaldo posterior: ${money(total.due - payment.cents)}\n\nRegistra solo dinero que ya cambió de manos.`,
            () => salePayment(cart, entries.length + 1, payment),
            refund,
        );
    }

    async function attach(file: File | undefined) {
        if (!file) return;
        setError('');
        try { setProof(await proofBase64(file)); } catch (e) { setError((e as Error).message); }
        if (fileRef.current) fileRef.current.value = '';
    }

    function showReceipt(entry: Payment) {
        setReceipt(paymentReceipt(data.shop.name, customer, lines, entries, entry));
    }

    async function copyReceipt() {
        if (!receipt) return;
        try { await navigator.clipboard.writeText(receipt); setCopied(true); } catch { setError('No se pudo copiar. Selecciona el texto y cópialo.'); }
    }

    const title = receipt ? 'Recibo' : image ? 'Comprobante' : mode === 'detail' ? 'Venta completa' : label;

    let body;
    if (receipt) {
        body = (
            <div className="space-y-3">
                <pre className="select-text whitespace-pre-wrap rounded-[22px] border border-[#E4E1D6] bg-white p-4 font-sans text-[15px] leading-6 text-[#13251A]">{receipt}</pre>
                <ActionButton label={copied ? 'Recibo copiado' : 'Copiar recibo'} icon={<Copy className="h-5 w-5" aria-hidden="true" />} onClick={copyReceipt} className="w-full" />
                <ActionButton label="Volver a la venta" variant="text" onClick={back} className="w-full" />
            </div>
        );
    } else if (image) {
        body = (
            <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- imagen en base64 que devuelve el backend */}
                <img src={`data:image/jpeg;base64,${image}`} alt={`Comprobante de ${customer}`} className="max-h-[65vh] w-full rounded-2xl object-contain" />
                <ActionButton label="Volver a la venta" variant="text" onClick={back} className="w-full" />
            </div>
        );
    } else if (mode !== 'detail') {
        body = (
            <div className="space-y-4">
                <p className="text-[15px] font-bold text-[#13251A]">{customer} · {refund ? 'Recibido' : 'Por cobrar'} {money(limit)}</p>
                <div>
                    <label htmlFor="sale-amount" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Importe</label>
                    <MoneyInput id="sale-amount" large value={amount} invalid={!!error} aria-describedby={error ? 'sale-error' : undefined} onChange={(e) => { setAmount(e.target.value); setError(''); }} placeholder="0.00" />
                </div>
                <div>
                    <p className="mb-1.5 text-[15px] font-bold text-[#13251A]">Medio de pago</p>
                    <Segmented label="Medio de pago" value={method} onChange={setMethod} options={[{ value: 'cash', label: 'Efectivo' }, { value: 'transfer', label: 'Transferencia' }]} />
                </div>
                <div>
                    <label htmlFor="sale-reference" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Referencia <span className="font-normal text-[#4B5A50]">(opcional)</span></label>
                    <input id="sale-reference" className={fieldClass} maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" />
                </div>
                <div className="space-y-2">
                    {proof ? (
                        <div className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local en base64 */}
                            <img src={`data:image/jpeg;base64,${proof}`} alt="Comprobante adjunto" className="max-h-48 w-full rounded-2xl bg-[#F6F5F0] object-contain" />
                            <button type="button" aria-label="Quitar comprobante" onClick={() => setProof(undefined)} className="press absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-[#13251A] shadow"><X className="h-5 w-5" aria-hidden="true" /></button>
                        </div>
                    ) : (
                        <>
                            <input ref={fileRef} type="file" accept="image/*" className="sr-only" id="sale-proof" onChange={(e) => void attach(e.target.files?.[0])} />
                            <label htmlFor="sale-proof" className="press flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[#7B887D] px-4 font-display text-base font-bold text-[#1E4D2B]">
                                <ImageUp className="h-5 w-5" aria-hidden="true" /> Adjuntar comprobante
                            </label>
                        </>
                    )}
                    <InlineNotice>Registra solo dinero ya recibido o devuelto. La foto queda en el negocio.</InlineNotice>
                </div>
                {error && <InlineNotice error id="sale-error">{error}</InlineNotice>}
                <ActionButton label="Revisar movimiento" busy={busy} tone={refund ? 'danger' : 'forest'} onClick={review} className="w-full" />
                <ActionButton label="Volver a la venta" variant="text" disabled={busy} onClick={back} className="w-full" />
            </div>
        );
    } else {
        const margin = total.net > 0 ? ` · ${((total.profit * 100) / total.net).toFixed(1).replace('.', ',')} %` : '';
        body = (
            <div className="space-y-4">
                <p className="font-display text-lg font-extrabold text-[#13251A]">{customer} · {lines.length} productos</p>
                <div className="space-y-2 rounded-[22px] bg-[#F6F5F0] p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">{total.cancelled ? 'Venta cancelada' : `Entrega ${when(lines[0].delivery)}`}</p>
                    <Row label="Subtotal" value={money(total.gross)} />
                    {total.discount > 0 && <Row label="Descuento" value={`−${money(total.discount)}`} />}
                    <Row label="Total" value={money(total.net)} strong />
                    {!total.cancelled && (
                        <>
                            <Row label="Recibido" value={money(total.received)} />
                            <p className="border-t border-[#E4E1D6] pt-2 font-display text-lg font-extrabold text-[#13251A]">{total.due ? `Por cobrar ${money(total.due)}` : 'Pagado'}</p>
                            <Row label={total.closed ? 'Costo real' : 'Costo previsto'} value={money(total.cost)} />
                            <p className="flex flex-wrap justify-between gap-x-3 text-[15px]">
                                <span className="text-[#4B5A50]">{total.closed ? 'Resultado real' : 'Resultado previsto'}</span>
                                <span className={`font-bold tabular-nums ${total.profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{money(total.profit)}{margin}</span>
                            </p>
                        </>
                    )}
                </div>
                {!consistent && <InlineNotice error>Los movimientos cambiaron. Cierra y vuelve a abrir la venta.</InlineNotice>}
                {consistent && !total.cancelled && (
                    <div className="space-y-2">
                        {total.due > 0 && <ActionButton label="Registrar cobro" disabled={busy} onClick={() => { setError(''); setMode('pay'); }} className="w-full" />}
                        {total.due > 0 && <PaymentAgreement order={lines[0]} balance={total.due} today={data.cash?.today ?? todayEcuador()} saved={saved} />}
                        {total.received > 0 && <ActionButton label="Registrar devolución" variant="text" disabled={busy} onClick={() => { setError(''); setMode('refund'); }} className="w-full" />}
                        {lines.every((l) => l.status === 'ready') && (
                            <ActionButton
                                label="Registrar entrega conjunta"
                                busy={busy}
                                onClick={() => commit('Registrar entrega', `${customer} · ${lines.length} productos\nPendiente de cobro ${money(total.due)}`, () => saleStatus(cart, 'delivered', entries.length))}
                                className="w-full"
                            />
                        )}
                    </div>
                )}
                <section aria-label="Productos de la venta" className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">Productos</p>
                    <ul className="divide-y divide-[#E4E1D6] rounded-[22px] border border-[#E4E1D6] bg-white">
                        {lines.map((l) => (
                            <li key={l.quote}>
                                <button type="button" disabled={busy} onClick={() => openLine(l.quote)} className="press flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-bold text-[#13251A]">{l.quantity} × {l.product}</span>
                                        <span className="block text-sm text-[#4B5A50]">{labels[l.status]} · {money(l.sale)}</span>
                                        <span className="block text-sm text-[#4B5A50]">Inicio {when(l.starts)}</span>
                                    </span>
                                    <span className="shrink-0 text-sm font-bold text-[#1E4D2B]">Preparación</span>
                                    <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
                {entries.length > 0 && (
                    <section aria-label="Movimientos" className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">Movimientos</p>
                        <ul className="divide-y divide-[#E4E1D6] rounded-[22px] border border-[#E4E1D6] bg-white">
                            {entries.map((e) => (
                                <li key={e.sequence} className="space-y-1 px-4 py-3">
                                    <p className="text-sm text-[#4B5A50]">Movimiento {e.sequence} · {when(e.created)}</p>
                                    <p className={`text-[15px] font-bold tabular-nums ${e.cents < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{e.method === 'transfer' ? 'Transferencia' : 'Efectivo'} · {money(e.cents)}</p>
                                    {!!e.reference && <p className="select-text break-words text-sm text-[#13251A]">{e.reference}</p>}
                                    <div className="-mx-4 flex flex-wrap">
                                        <ActionButton label="Ver recibo" variant="text" disabled={busy || !consistent} onClick={() => showReceipt(e)} />
                                        {e.pictured && <ActionButton label="Ver comprobante" variant="text" disabled={busy} onClick={() => run(async () => setImage((await saleProof(cart, e.sequence)).photo))} />}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {error && <InlineNotice error>{error}</InlineNotice>}
                {consistent && !total.cancelled && !total.received && lines.every((l) => l.status !== 'delivered') && (
                    <ActionButton
                        label="Cancelar venta"
                        variant="text"
                        tone="danger"
                        disabled={busy}
                        onClick={() => commit('Cancelar venta', `${customer}\nSe cancelarán todos los productos y se liberará la agenda. Los consumos registrados se conservan.`, () => saleStatus(cart, 'cancelled', entries.length), true)}
                        className="w-full"
                    />
                )}
            </div>
        );
    }

    return <Sheet title={title} onClose={back}>{body}</Sheet>;
}
