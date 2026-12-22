import { describe, expect, it } from 'vitest';
import { durationWords, percent, shortDay, weekScale, weekSegments } from './receiptDashboard';

const week = (over: Partial<Record<string, number>> = {}) => ({ start: '2027-01-18', auto: 0, manual: 0, dismissed: 0, pending: 0, unidentified: 0, ...over });

describe('tablero de comprobantes', () => {
    it('junta lo que espera revisión (pendiente o sin identificar)', () => {
        expect(weekSegments(week({ auto: 3, pending: 1, unidentified: 2, dismissed: 1 }))).toEqual({ auto: 3, manual: 0, waiting: 3, dismissed: 1 });
    });
    it('todas las semanas comparten la escala de la más alta', () => {
        expect(weekScale([week({ auto: 2 }), week({ auto: 5, dismissed: 2 })])).toBe(7);
        expect(weekScale([week()])).toBe(1);
    });
    it('dice fechas y tiempos en palabras', () => {
        expect(shortDay('2027-01-18')).toBe('18 ene');
        expect(durationWords(null)).toBe('—');
        expect(durationWords(0.4)).toBe('1 min');
        expect(durationWords(3)).toBe('3 min');
        expect(durationWords(240)).toBe('4 h');
        expect(durationWords(60 * 72)).toBe('3 días');
        expect(percent(1, 3)).toBe(33);
        expect(percent(1, 0)).toBe(0);
    });
});
