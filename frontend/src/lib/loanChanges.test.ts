import { describe, expect, it } from 'vitest';
import { loanChangeTitle, loanPeriodName } from './loanChanges';

describe('cambios de préstamo', () => {
    it('nombra cada solicitud como la app', () => {
        expect(loanChangeTitle({ months: 4, status: 'pending' })).toBe('Ampliar a 4 cuotas');
        expect(loanChangeTitle({ months: 0, status: 'pending' })).toBe('Liquidación anticipada');
        expect(loanChangeTitle({ months: 0, status: 'approved' })).toBe('Cobro pendiente');
    });
    it('escribe el mes completo', () => {
        expect(loanPeriodName('2027-04')).toBe('abril 2027');
    });
});
