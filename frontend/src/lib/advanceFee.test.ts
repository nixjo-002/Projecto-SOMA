import { describe, expect, it } from 'vitest';
import { carriesForward, isAdvanceFee } from './advanceFee';

describe('cuota de diciembre adelantada', () => {
    it('es una cuota con part > 0; la cuota normal (part 0 o sin part) no', () => {
        expect(isAdvanceFee({ type: 'fee', part: 1 })).toBe(true);
        expect(isAdvanceFee({ type: 'fee', part: '1' })).toBe(true);
        expect(isAdvanceFee({ type: 'fee', part: 0 })).toBe(false);
        expect(isAdvanceFee({ type: 'fee' })).toBe(false);
        expect(isAdvanceFee({ type: 'agasajo', part: 1 })).toBe(false);
    });
    it('se arrastra como el agasajo', () => {
        expect(carriesForward({ type: 'fee', part: 1 })).toBe(true);
        expect(carriesForward({ type: 'agasajo' })).toBe(true);
        expect(carriesForward({ type: 'fee', part: 0 })).toBe(false);
        expect(carriesForward({ type: 'adminFee' })).toBe(false);
    });
});
