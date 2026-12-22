import { describe, expect, it } from 'vitest';
import { closingParts, closingStatus, impactText, loanImpact, type MemberClosing } from './memberClosing';
import { direction, historyRows, timeline, type MoneyEvent } from './moneyHistory';

const money = (n: number) => `$${n.toFixed(2)}`;
const closing: Extract<MemberClosing, { available: true }> = {
    available: true, fee: 240, agasajo: 0, extra: 0, interest: 12.5, total: 252.5, pending: 220, refund: false,
    attributed: 20, thresholdPercent: 65, goal: 13, ownPaid: 0, ownPending: 4, gap: 9, basis: 'previous_cycle',
};

describe('cierre estimado', () => {
    it('muestra solo las partes con valor', () => {
        expect(closingParts(closing).map((p) => p.key)).toEqual(['fee', 'interest']);
    });
    it('explica la meta sin llamarla deuda', () => {
        expect(closingStatus(closing, money)).toMatchObject({ tone: 'warn', title: 'Cómo influyen tus pagos' });
        expect(closingStatus({ ...closing, gap: 0, ownPaid: 13 }, money).title).toBe('Ya alcanzaste la meta estimada');
        expect(closingStatus({ ...closing, gap: 0 }, money).title).toBe('Vas por buen camino');
        expect(closingStatus({ ...closing, attributed: 0 }, money).title).toBe('Todavía no hay intereses estimados');
    });
    it('solo da el efecto del préstamo si el costo coincide con el plan', () => {
        const impact = { before: 10, after: 18, cost: 6, difference: 2 };
        expect(loanImpact(impact, 6)).toBe(2);
        expect(loanImpact(impact, 6.01)).toBeNull();
        expect(loanImpact(null, 6)).toBeNull();
        expect(impactText(2, money)).toContain('$2.00 mayor');
        expect(impactText(-1.5, money)).toContain('$1.50 menor');
        expect(impactText(0, money)).toContain('justo');
    });
});

describe('mis movimientos', () => {
    const events: MoneyEvent[] = [
        { day: '2027-01-12', kind: 'deposit', bucket: 'fee', amount: 20, period: '2027-01' },
        { day: '2027-02-01', kind: 'funding', bucket: 'fee', amount: 3.1, operation: 'Préstamo 1' },
        { day: '2027-02-01', kind: 'funding', bucket: 'agasajo', amount: 1.2, operation: 'Préstamo 1' },
        { day: '2027-03-12', kind: 'return', bucket: 'fee', amount: 1.05, earned: 0.1, operation: 'Préstamo 1' },
    ];
    it('une las bolsas de una misma salida, en centavos', () => {
        const rows = timeline(events);
        expect(rows).toHaveLength(3);
        expect(rows[1]).toMatchObject({ amount: 4.3, items: [{ bucket: 'fee' }, { bucket: 'agasajo' }] });
    });
    it('filtra ahorro, operaciones o una operación', () => {
        expect(historyRows(events, 'savings')).toHaveLength(1);
        expect(historyRows(events, 'operations')).toHaveLength(2);
        expect(historyRows(events, '', 'Préstamo 1').map((r) => r.kind)).toEqual(['funding', 'return']);
    });
    it('lee cada movimiento desde el ahorro del socio', () => {
        expect(direction('return')).toBe('in');
        expect(direction('funding')).toBe('out');
    });
});
