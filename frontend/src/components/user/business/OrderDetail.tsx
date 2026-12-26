"use client";

import { useState } from 'react';
import { toast } from 'sonner';
import { ActionButton, InlineNotice, MoneyInput } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Segmented, Sheet } from '@/components/user/panel/ui';
import { money, numberField, type Workshop } from '@/lib/business/model';
import { due, labels, next, openOrder, paid, when, type Order } from '@/lib/business/orders';
import { changeStatus, recordCollection } from './businessApi';
import { CostSummary, RunPanel } from './RunPanel';
import { SalePanel } from './SalePanel';
import { PaymentAgreement } from './PaymentAgreement';
import { todayEcuador } from '@/lib/business/format';
import { OrderSchedule } from './OrderCreate';
import { QuoteResult } from './ProductsPanel';

// Detalle de un pedido, con las mismas reglas que la app (mobile/src/business/OrderSheet.tsx):
// cobrar o devolver solo lo que ya cambió de manos, entregar un pedido listo y cancelar uno sin
// cobros, reprogramar uno confirmado (OrderSchedule) y ver sus tandas, costos y compras. Iniciar y terminar la preparación (descuenta y repone inventario) va en RunPanel. Un
// pedido que es parte de una venta de varios productos abre la venta (SalePanel); desde ahí, cada
// producto se abre aquí solo para prepararlo: el cobro, la entrega y la cancelación son de la venta.

type Mode = 'detail' | 'pay' | 'refund' | 'run' | 'move' | 'plan';

function Row({ label, value }: { label: string; value: string }) {
    return (
        <p className="flex flex-wrap justify-between gap-x-3 text-[15px]">
            <span className="text-[#4B5A50]">{label}</span>
            <span className="font-bold tabular-nums text-[#13251A]">{value}</span>
        </p>
    );
}

export function OrderDetail({ order: opened, data, close, saved }: { order: Order; data: Workshop; close: () => void; saved: () => Promise<unknown> }) {
    const [line, setLine] = useState<string | null>(null);
    const [mode, setMode] = useState<Mode>('detail');
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const order = line ? data.orders.find((o) => o.quote === line) ?? opened : opened;
    const customer = data.customers.find((c) => c.id === order.customer)?.name ?? 'Pedido';
    const refund = mode === 'refund';
    const limit = refund ? paid(order) : due(order);
    const plan = data.quotes.find((q) => q.id === order.quote)?.snapshot ?? data.olderPlans?.[order.quote];

    if (opened.cart && !line) {
        return <SalePanel cart={opened.cart} data={data} close={close} saved={saved} openLine={(quote) => { setLine(quote); setMode('detail'); setError(''); }} />;
    }
    // Un producto de una venta vuelve a la venta al cerrarse.
    const leave = line ? () => { setLine(null); setMode('detail'); setError(''); } : close;

    async function run(action: () => Promise<unknown>) {
        setBusy(true);
        setError('');
        try {
            await action();
            await saved();
            close();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }

    async function collect() {
        let cents: number;
        try {
            cents = numberField(amount, 'Importe', true, 1, 100000000000);
            if (cents > limit) throw new Error(`El máximo es ${money(limit)}.`);
        } catch (e) {
            setError((e as Error).message);
            return;
        }
        const ok = await somaConfirm({
            title: refund ? 'Confirmar devolución' : 'Confirmar cobro',
            message: `${customer} · ${order.quantity} × ${order.product}\n${refund ? 'A devolver' : 'A registrar'}: ${money(cents)}\nMedio de pago: ${method === 'cash' ? 'Efectivo' : 'Transferencia'}\nSaldo posterior: ${money(due(order) + (refund ? cents : -cents))}\n\nRegistra solo dinero que ya cambió de manos.`,
            confirmText: refund ? 'Registrar devolución' : 'Registrar cobro',
            danger: refund,
        });
        if (!ok) return;
        // El número de movimiento se fija aquí: un reintento no duplica el cobro (lo dedup el backend).
        await run(() => recordCollection({ quote: order.quote, sequence: order.entries.length + 1, cents: refund ? -cents : cents, method }));
    }

    async function advance(status: 'ready' | 'delivered' | 'cancelled') {
        const titles = { ready: 'Marcar listo', delivered: 'Registrar entrega', cancelled: 'Cancelar pedido' } as const;
        const detail = status === 'cancelled'
            ? order.production ? 'Se libera la franja. Los consumos y las bajas de inventario se conservan.' : 'Se libera la franja y se conserva el historial.'
            : status === 'delivered' ? `Pendiente de cobro ${money(due(order))}` : `Nuevo estado · ${labels[status]}`;
        const ok = await somaConfirm({ title: titles[status], message: `${customer} · ${order.quantity} × ${order.product}\n${when(order.delivery)}\n${detail}`, confirmText: titles[status], danger: status === 'cancelled' });
        if (ok) await run(() => changeStatus(order.quote, status));
    }

    if (mode === 'run') {
        return <RunPanel order={order} data={data} plan={plan} customer={customer} close={() => setMode('detail')} saved={saved} />;
    }

    if (mode === 'move') {
        return <OrderSchedule data={data} order={order} close={() => setMode('detail')} saved={() => { void saved(); toast.success('Pedido reprogramado'); close(); }} />;
    }
    if (mode === 'plan' && plan) {
        return (
            <Sheet title="Producción y costos" onClose={() => setMode('detail')}>
                <div className="space-y-4">
                    <p className="-mt-2 text-sm text-[#4B5A50]">{order.quantity} × {order.product}</p>
                    <QuoteResult q={plan} />
                    <ActionButton label="Volver al pedido" variant="text" tone="muted" onClick={() => setMode('detail')} className="w-full" />
                </div>
            </Sheet>
        );
    }
    if (mode !== 'detail') {
        return (
            <Sheet title={refund ? 'Registrar devolución' : 'Registrar cobro'} onClose={close}>
                <div className="space-y-4">
                    <p className="text-[15px] font-bold text-[#13251A]">{customer} · {refund ? 'Recibido' : 'Por cobrar'} {money(limit)}</p>
                    <div>
                        <label htmlFor="business-amount" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Importe</label>
                        <MoneyInput id="business-amount" large value={amount} invalid={!!error} aria-describedby={error ? 'business-amount-error' : undefined} onChange={(e) => { setAmount(e.target.value); setError(''); }} placeholder="0.00" />
                        {error && <InlineNotice error id="business-amount-error">{error}</InlineNotice>}
                    </div>
                    <div>
                        <p className="mb-1.5 text-[15px] font-bold text-[#13251A]">Medio de pago</p>
                        <Segmented label="Medio de pago" value={method} onChange={setMethod} options={[{ value: 'cash', label: 'Efectivo' }, { value: 'transfer', label: 'Transferencia' }]} />
                    </div>
                    <ActionButton label={refund ? 'Revisar devolución' : 'Revisar cobro'} busy={busy} tone={refund ? 'danger' : 'forest'} onClick={collect} className="w-full" />
                    <ActionButton label="Volver al pedido" variant="text" disabled={busy} onClick={() => { setMode('detail'); setError(''); setAmount(''); }} className="w-full" />
                </div>
            </Sheet>
        );
    }

    const step = next[order.status];
    return (
        <Sheet title={customer} onClose={leave}>
            <div className="space-y-4">
                <div className="space-y-1.5">
                    <p className="font-display text-lg font-extrabold text-[#13251A]">{order.quantity} × {order.product}</p>
                    <Row label="Estado" value={labels[order.status]} />
                    <Row label="Entrega" value={when(order.delivery)} />
                    {openOrder(order) && order.status !== 'ready' && <><Row label="Inicio" value={when(order.starts)} /><Row label="Fin de producción" value={when(order.finishes)} /></>}
                    {!!order.notes && <p className="rounded-2xl bg-[#F6F5F0] px-3 py-2 text-[15px] text-[#13251A]">{order.notes}</p>}
                    {plan && <ActionButton label={order.cart ? 'Ver cotización antes del descuento' : 'Ver tandas, costos y compras'} variant="text" onClick={() => setMode('plan')} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                </div>
                <div className="space-y-2 rounded-[22px] bg-[#F6F5F0] p-4">
                    <div className="flex flex-wrap gap-4">
                        <p className="flex-1"><span className="block text-sm text-[#4B5A50]">Total</span><span className="text-[15px] font-bold tabular-nums text-[#13251A]">{money(order.sale)}</span></p>
                        <p className="flex-1"><span className="block text-sm text-[#4B5A50]">Recibido</span><span className="text-[15px] font-bold tabular-nums text-[#13251A]">{money(paid(order))}</span></p>
                    </div>
                    <p className="border-t border-[#E4E1D6] pt-2 font-display text-lg font-extrabold text-[#13251A]">
                        {order.status === 'cancelled' ? 'Cancelado' : due(order) ? `Por cobrar ${money(due(order))}` : 'Pagado'}
                    </p>
                    {order.entries.map((entry) => (
                        <p key={entry.sequence} className="text-sm tabular-nums text-[#4B5A50]">{when(entry.created)} · {entry.method === 'cash' ? 'Efectivo' : 'Transferencia'} · {money(entry.cents)}</p>
                    ))}
                    {!order.cart && due(order) > 0 && <ActionButton label="Registrar cobro" disabled={busy} onClick={() => setMode('pay')} className="w-full" />}
                    {!order.cart && order.status !== 'cancelled' && due(order) > 0 && <PaymentAgreement order={order} balance={due(order)} today={data.cash?.today ?? todayEcuador()} saved={saved} />}
                    {!order.cart && paid(order) > 0 && <ActionButton label="Registrar devolución" variant="text" disabled={busy} onClick={() => setMode('refund')} className="w-full" />}
                    {order.cart && <ActionButton label="Ver venta completa" variant="text" disabled={busy} onClick={leave} className="w-full" />}
                </div>
                {order.production?.result && <CostSummary result={order.production.result} cancelled={order.status === 'cancelled'} />}
                {error && <InlineNotice error>{error}</InlineNotice>}
                {step === 'preparing' && <ActionButton label="Iniciar preparación" disabled={busy} onClick={() => { setError(''); setMode('run'); }} className="w-full" />}
                {step === 'ready' && order.production && <ActionButton label="Marcar listo" disabled={busy} onClick={() => { setError(''); setMode('run'); }} className="w-full" />}
                {step === 'delivered' && !order.cart && <ActionButton label="Registrar entrega" busy={busy} onClick={() => advance('delivered')} className="w-full" />}
                {step === 'ready' && !order.production && !order.cart && <ActionButton label="Marcar listo" busy={busy} onClick={() => advance('ready')} className="w-full" />}
                {!order.cart && order.status === 'confirmed' && <ActionButton label="Reprogramar" variant="text" disabled={busy} onClick={() => { setError(''); setMode('move'); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                {!order.cart && openOrder(order) && (paid(order) > 0
                    ? <InlineNotice>Para cancelar, devuelve primero el importe recibido y registra la devolución.</InlineNotice>
                    : <ActionButton label="Cancelar pedido" variant="text" tone="danger" disabled={busy} onClick={() => advance('cancelled')} className="w-full" />)}
            </div>
        </Sheet>
    );
}
