"use client";

import { useState } from 'react';
import { ActionButton, InlineNotice, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { money } from '@/lib/business/model';
import { paymentLabel, type Order } from '@/lib/business/orders';
import { setPaymentDue } from './businessApi';

// Fecha de pago acordada, como mobile/src/business/PaymentAgreement.tsx: el saldo de un pedido (o de
// una venta conjunta) se proyecta en Caja para esa fecha. No mueve dinero: la caja solo cambia
// cuando se registra el cobro.

export function PaymentAgreement({ order, balance, today, saved }: { order: Order; balance: number; today: string; saved: () => Promise<unknown> }) {
    const previous = order.paymentDue ?? '';
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const fallback = order.status === 'delivered' || order.delivery.slice(0, 10) <= today ? 'hoy' : 'el día de la entrega';
    const id = `payment-due-${order.cart ?? order.quote}`;
    async function choose(day: string) {
        if (day === previous || busy) return;
        if (day && day < today) return setError('Elige hoy o una fecha posterior.');
        setError('');
        const title = day ? 'Guardar fecha' : 'Quitar fecha';
        const date = day ? 'el ' + day.split('-').reverse().join('/') : fallback;
        if (!(await somaConfirm({ title, message: `SOMA proyectará el cobro de ${money(balance)} ${date}. La caja solo cambia cuando registras el cobro.`, confirmText: title, cancelText: 'Volver' }))) return;
        setBusy(true);
        try {
            await setPaymentDue({ id: order.cart ?? order.quote, grouped: !!order.cart, previous, day, balance });
            await saved();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-[15px] font-bold text-[#13251A]">Fecha de pago acordada <span className="font-normal text-[#4B5A50]">(opcional)</span></label>
            <input id={id} type="date" className={fieldClass} min={today} value={previous} disabled={busy} aria-busy={busy}
                onChange={(e) => void choose(e.target.value)} />
            <p className={`text-sm ${previous && previous <= today ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>
                {previous
                    ? (previous <= today ? paymentLabel(previous, today) + '. ' : '') + 'Los abonos reducen el saldo y mantienen esta fecha.'
                    : 'Si el cliente pagará después, elige la fecha para cobrar el saldo.'}
            </p>
            {previous && <ActionButton label="Quitar fecha" variant="text" tone="muted" disabled={busy} onClick={() => void choose('')} />}
            {error && <InlineNotice error>{error}</InlineNotice>}
        </div>
    );
}
