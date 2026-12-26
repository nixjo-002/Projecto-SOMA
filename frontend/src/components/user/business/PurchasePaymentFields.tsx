"use client";

import { BrandField, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { Segmented } from '@/components/user/panel/ui';
import { money } from '@/lib/business/model';
import { splitPurchase, type PurchasePayment } from '@/lib/business/supplyOrders';

// «¿Cómo pagaste?» de una compra o de la recepción de una orden, como la app
// (mobile/src/business/PurchasePaymentFields.tsx). El saldo queda como cuenta por pagar al proveedor.

export const initialPayment: PurchasePayment = { mode: 'full', amount: '', due: '' };

export function PurchasePaymentFields({ id, payment, change, today, total }: {
    id: string; payment: PurchasePayment; change: (payment: PurchasePayment) => void; today: string; total?: number;
}) {
    let summary: ReturnType<typeof splitPurchase> | undefined;
    if (total) {
        try {
            summary = splitPurchase(total, { ...payment, due: payment.due || today });
        } catch {
            // Al revisar la compra se explica cómo corregir un importe incompleto.
        }
    }
    return (
        <div className="space-y-3">
            <div>
                <p className="mb-1.5 text-[15px] font-bold text-[#13251A]">¿Cómo pagaste?</p>
                <Segmented label="¿Cómo pagaste?" value={payment.mode} onChange={(mode) => change({ ...payment, mode })}
                    options={[{ value: 'full', label: 'Contado' }, { value: 'partial', label: 'Abono' }, { value: 'credit', label: 'A crédito' }]} />
            </div>
            {payment.mode === 'partial' && (
                <BrandField label="Abono de hoy" htmlFor={`${id}-amount`}>
                    <MoneyInput id={`${id}-amount`} maxLength={12} value={payment.amount} onChange={(e) => change({ ...payment, amount: e.target.value })} />
                </BrandField>
            )}
            {payment.mode !== 'full' && (
                <BrandField label="¿Cuándo debes pagar el saldo?" htmlFor={`${id}-due`}>
                    <input id={`${id}-due`} type="date" className={fieldClass} min={today} value={payment.due} onChange={(e) => change({ ...payment, due: e.target.value })} />
                </BrandField>
            )}
            {summary && (
                <p aria-live="polite" className="whitespace-pre-line text-[15px] font-bold text-[#13251A]">
                    {summary.paid ? `Salida de caja · ${money(summary.paid)}` : 'Sin pago hoy'}
                    {summary.remaining ? `\nPor pagar al proveedor · ${money(summary.remaining)}` : ' · Sin deuda'}
                </p>
            )}
        </div>
    );
}
