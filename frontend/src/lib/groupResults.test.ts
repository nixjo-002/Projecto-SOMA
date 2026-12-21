import { describe, expect, it } from 'vitest';
import { loanShare, monthBars, monthName, type GroupResults } from './groupResults';

const results = {
    year: 2027, inflows: 300, inUse: 200,
    sources: { vouchers: 300, sales: 0, movements: 0, repayments: 0 },
    months: [{ period: '2027-01', amount: 200 }, { period: '2027-02', amount: 1 }, { period: '2027-03', amount: 0 }],
    loans: { count: 1, lent: 200, returned: 50, pending: 150, interest: 6, expected: 12 },
    activities: { count: 0, invested: 0, recovered: 0, gain: 0, loss: 0, exposed: 50 },
    missing: 0, books: true, asOf: '2027-02-01T00:00:00Z',
} satisfies GroupResults;

describe('resultados del grupo', () => {
    it('nombra los meses del ciclo', () => {
        expect(monthName('2027-09')).toBe('Septiembre');
    });
    it('dibuja cada mes relativo al mayor, sin esconder los pequeños', () => {
        expect(monthBars(results.months).map((m) => m.height)).toEqual([100, 4, 0]);
        expect(monthBars([{ period: '2027-01', amount: 0 }])[0].height).toBe(0);
    });
    it('separa el capital en uso entre préstamos y actividades', () => {
        expect(loanShare(results)).toBe(75);
        expect(loanShare({ ...results, inUse: 0 })).toBe(0);
    });
});
