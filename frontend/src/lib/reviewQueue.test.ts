import { describe, expect, it } from 'vitest';
import { buildReviewQueue } from './reviewQueue';

const names: Record<string, string> = { a: 'Pérez Mora - Ana Lucía', b: 'Ruiz Vera - Beto' };

describe('cola «Por revisar» de la Caja', () => {
    it('agrupa los comprobantes por socio y pone después las solicitudes pendientes', () => {
        const rows = buildReviewQueue(
            [
                { userId: 'a', intakeId: '1', parsedAmount: 40.5 },
                { userId: 'b', intakeId: '2', parsedAmount: 20 },
                { userId: 'b', intakeId: '3', parsedAmount: null },
                { userId: 'x', intakeId: '4', parsedAmount: null },
            ],
            [
                { id: 'r2', status: 'pending', amount: '300', term_months: 6, created_at: '2027-01-05' },
                { id: 'r1', status: 'pending', amount: 100, term_months: 1, created_at: '2027-01-02' },
                { id: 'r0', status: 'approved', amount: 50, term_months: 2 },
            ],
            (id) => names[id] ?? null,
            () => 'Socia',
        );
        expect(rows.map((r) => r.key)).toEqual(['receipt:a', 'receipt:b', 'receipt:x', 'loan:r1', 'loan:r2']);
        expect(rows[0]).toMatchObject({ amount: 40.5, label: '1 comprobante', known: true });
        expect(rows[1]).toMatchObject({ amount: null, count: 2, label: '2 comprobantes' });
        expect(rows[2]).toMatchObject({ name: 'Socio por verificar', known: false, label: '1 comprobante · monto por verificar' });
        expect(rows[3]).toMatchObject({ amount: 100, label: 'Préstamo · 1 mes' });
        expect(rows[4]).toMatchObject({ amount: 300, label: 'Préstamo · 6 meses' });
    });

    it('sin pendientes no hay filas', () => {
        expect(buildReviewQueue([], [{ id: 'r', status: 'rejected', amount: 1, term_months: 1 }], () => null, () => '')).toEqual([]);
    });
});
