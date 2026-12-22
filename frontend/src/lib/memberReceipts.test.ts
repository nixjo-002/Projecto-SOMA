import { describe, expect, it } from 'vitest';
import { fitWithin, needsReencode, receiptChanges, receiptItems, receiptStatus, stillProcessing, type MemberReceipt } from './memberReceipts';

const base: MemberReceipt = { id: 'a', received_at: '2027-01-10T15:00:00Z', status: 'processing' };

describe('comprobantes del socio', () => {
    it('explica cada estado como la app', () => {
        expect(receiptStatus(base).title).toBe('Procesando');
        expect(receiptStatus({ ...base, status: 'review', reason: 'unreadable' }).detail).toContain('lectura automática');
        expect(receiptStatus({ ...base, status: 'applied', personal: 40.5 })).toMatchObject({ title: 'Pago registrado', tone: 'good' });
        expect(receiptStatus({ ...base, status: 'applied', personal: 0 }).title).toBe('Comprobante registrado');
        expect(receiptStatus({ ...base, status: 'applied', personal: 20, unassigned: 5 }).title).toBe('Pendiente de asignación');
        expect(receiptStatus({ ...base, status: 'dismissed', reason: 'duplicate' }).title).toBe('Comprobante duplicado');
        expect(receiptStatus({ ...base, status: 'dismissed', reason: 'soma_screen' }).title).toBe('Imagen no válida');
        expect(receiptStatus({ ...base, status: 'dismissed', reason: 'manual' }).title).toBe('No se registró el pago');
    });

    it('avisa del cambio y recarga los cargos cuando un envío se registra', () => {
        const applied = { ...base, status: 'applied' as const, personal: 40.5 };
        expect(receiptChanges([base], [applied])).toEqual({ notice: applied, refresh: true });
        const review = { ...base, status: 'review' as const };
        expect(receiptChanges([base], [review])).toEqual({ notice: review, refresh: false });
        expect(receiptChanges([], [applied]).refresh).toBe(false);
        expect(receiptChanges([base], [applied, { ...applied, id: 'b' }]).refresh).toBe(true);
    });

    it('solo vuelve a consultar mientras algo se procesa', () => {
        expect(stillProcessing([base])).toBe(true);
        expect(stillProcessing([{ ...base, status: 'review' }])).toBe(false);
    });

    it('nombra los cargos con el concepto del socio', () => {
        const items = receiptItems({ ...base, status: 'applied', items: [{ concept: 'fee', amount: 40, fine: 0 }, { concept: 'adminFee', amount: 0.5, fine: 0 }] });
        expect(items.map((i) => i.label)).toEqual(['Cuota mensual', 'Gestión']);
    });

    it('vuelve a codificar lo que el backend no acepta o pesa demasiado', () => {
        expect(needsReencode('image/jpeg', 1_000_000)).toBe(false);
        expect(needsReencode('image/heic', 1_000_000)).toBe(true);
        expect(needsReencode('image/png', 5_000_000)).toBe(true);
        expect(fitWithin(4000, 3000)).toEqual({ width: 2400, height: 1800 });
        expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    });
});
