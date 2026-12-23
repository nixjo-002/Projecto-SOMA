import { describe, expect, it } from 'vitest';
import { caseLink, durationWords, percent, receivedWords, shortDay, weekScale, weekSegments, type ReasonCase } from './receiptDashboard';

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

    const reasonCase = (over: Partial<ReasonCase>): ReasonCase => ({
        intakeId: '11111111-2222-4333-8444-555555555555', receivedAt: '2027-01-18T15:05:00Z', outcome: 'pending', amount: 41,
        memberName: 'Pérez Gómez - Ana Lucía', userId: 'u1', groupName: 'Grupo 2027', groupSlug: 'grupo-2027', ...over,
    });
    it('un comprobante que espera lleva al pago del socio con ese comprobante', () => {
        expect(caseLink(reasonCase({}))).toEqual({
            href: '/admin/groups/grupo-2027?tab=pagos&pay=u1&intake=11111111-2222-4333-8444-555555555555',
            label: 'Registrar pago',
        });
        expect(caseLink(reasonCase({ outcome: 'unidentified', userId: null }))).toEqual({ href: '/admin/receipt-review', label: 'Ver en Revisar comprobantes' });
        expect(caseLink(reasonCase({ groupSlug: null }))?.href).toBe('/admin/receipt-review');
        expect(caseLink(reasonCase({ outcome: 'manual' }))).toBeNull();
    });
    it('la hora de llegada va en hora de Ecuador', () => {
        expect(receivedWords('2027-01-18T15:05:00Z')).toBe('18 ene, 10:05');
        expect(receivedWords('2027-01-19T03:30:00Z')).toBe('18 ene, 22:30');
    });
});
