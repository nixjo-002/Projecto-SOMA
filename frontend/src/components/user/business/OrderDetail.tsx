"use client";

import { useState } from 'react';
import { ActionButton, InlineNotice, MoneyInput } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Segmented, Sheet } from '@/components/user/panel/ui';
import { money, numberField, type Workshop } from '@/lib/business/model';
import { due, labels, next, openOrder, paid, when, type Order } from '@/lib/business/orders';
import { saleTotals } from '@/lib/business/sales';
import { changeStatus, recordCollection } from './businessApi';
import { CostSummary, RunPanel } from './RunPanel';

// Detalle de un pedido, con las mismas reglas que la app (mobile/src/business/OrderSheet.tsx):
// cobrar o devolver solo lo que ya cambió de manos, entregar un pedido listo y cancelar uno sin
// cobros. Iniciar y terminar la preparación (descuenta y repone inventario) va en RunPanel.

type Mode = 'detail' | 'pay' | 'refund' | 'run';

function Row({ label, value }: { label: string; value: string }) {
    return (
        <p className="flex flex-wrap justify-between gap-x-3 text-[15px]">
            <span className="text-[#4B5A50]">{label}</span>
            <span className="font-bold tabular-nums text-[#13251A]">{value}</span>
        </p>
    );
}

function SaleDetail({ order, data }: { order: Order; data: Workshop }) {
    const lines = data.orders.filter((line) => line.cart === order.cart);
    const totals = saleTotals(lines);
    return (
        <div className="space-y-3">
            <p className="text-[15px] text-[#4B5A50]">Entrega {when(order.delivery)}</p>
            <ul className="divide-y divide-[#E4E1D6] rounded-2xl border border-[#E4E1D6]">
                {lines.map((line) => (
                    <li key={line.quote} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[15px]">
                        <span className="min-w-0"><span className="block font-bold text-[#13251A]">{line.quantity} × {line.product}</span><span className="text-sm text-[#4B5A50]">{labels[line.status]}</span></span>
                        <span className="font-bold tabular-nums text-[#13251A]">{money(line.sale)}</span>
                    </li>
                ))}
            </ul>
            {totals.discount > 0 && <Row label="Descuento" value={money(totals.discount)} />}
            <Row label="Total" value={money(totals.net)} />
            <Row label="Recibido" value={money(totals.received)} />
            {!totals.cancelled && <p className="font-display text-lg font-extrabold text-[#13251A]">{totals.due ? `Por cobrar ${money(totals.due)}` : 'Pagado'}</p>}
            <InlineNotice>Una venta con varios productos se cobra y se entrega desde la app SOMA, que reúne sus pagos en un solo recibo.</InlineNotice>
        </div>
    );
}

export function OrderDetail({ order, data, close, saved }: { order: Order; data: Workshop; close: () => void; saved: () => Promise<unknown> }) {
    const [mode, setMode] = useState<Mode>('detail');
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const customer = data.customers.find((c) => c.id === order.customer)?.name ?? 'Pedido';
    const refund = mode === 'refund';
    const limit = refund ? paid(order) : due(order);
    const plan = data.quotes.find((q) => q.id === order.quote)?.snapshot ?? data.olderPlans?.[order.quote];

    if (order.cart) {
        return (
            <Sheet title={customer} onClose={close}>
                <SaleDetail order={order} data={data} />
            </Sheet>
        );
    }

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
        <Sheet title={customer} onClose={close}>
            <div className="space-y-4">
                <div className="space-y-1.5">
                    <p className="font-display text-lg font-extrabold text-[#13251A]">{order.quantity} × {order.product}</p>
                    <Row label="Estado" value={labels[order.status]} />
                    <Row label="Entrega" value={when(order.delivery)} />
                    {openOrder(order) && order.status !== 'ready' && <><Row label="Inicio" value={when(order.starts)} /><Row label="Fin de producción" value={when(order.finishes)} /></>}
                    {!!order.notes && <p className="rounded-2xl bg-[#F6F5F0] px-3 py-2 text-[15px] text-[#13251A]">{order.notes}</p>}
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
                    {due(order) > 0 && <ActionButton label="Registrar cobro" disabled={busy} onClick={() => setMode('pay')} className="w-full" />}
                    {paid(order) > 0 && <ActionButton label="Registrar devolución" variant="text" disabled={busy} onClick={() => setMode('refund')} className="w-full" />}
                </div>
                {order.production?.result && <CostSummary result={order.production.result} cancelled={order.status === 'cancelled'} />}
                {error && <InlineNotice error>{error}</InlineNotice>}
                {step === 'preparing' && <ActionButton label="Iniciar preparación" disabled={busy} onClick={() => { setError(''); setMode('run'); }} className="w-full" />}
                {step === 'ready' && order.production && <ActionButton label="Marcar listo" disabled={busy} onClick={() => { setError(''); setMode('run'); }} className="w-full" />}
                {step === 'delivered' && <ActionButton label="Registrar entrega" busy={busy} onClick={() => advance('delivered')} className="w-full" />}
                {step === 'ready' && !order.production && <ActionButton label="Marcar listo" busy={busy} onClick={() => advance('ready')} className="w-full" />}
                {openOrder(order) && (paid(order) > 0
                    ? <InlineNotice>Para cancelar, devuelve primero el importe recibido y registra la devolución.</InlineNotice>
                    : <ActionButton label="Cancelar pedido" variant="text" tone="danger" disabled={busy} onClick={() => advance('cancelled')} className="w-full" />)}
            </div>
        </Sheet>
    );
}
