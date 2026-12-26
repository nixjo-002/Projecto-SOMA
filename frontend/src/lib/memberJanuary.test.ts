import { describe, expect, it } from 'vitest';
import { enrichAll, type RawCharge } from './memberFinance';
import { buildYearMonths } from './memberPanel';
import { januaryBlock } from './memberJanuary';

// Grupo 2027: en enero la cuota de enero (15/01), la de diciembre adelantada (part 1, 15/02) y la gestión.
const config = { fees: { enabled: true, amount: 20, paymentDayOfMonth: 15, fineType: 'fixed', fineAmount: 2 }, adminFee: { enabled: true, amount: 0.5 } };
const open = (id: string, type: string, amount: number, due: string, part = 0): RawCharge => ({
    id, type, amount, paid_amount: 0, fine_amount: 0, status: 'pending', due_date: due, period: '2027-01', part,
});
const raw: RawCharge[] = [
    open('f1', 'fee', 20, '2027-01-16T04:59:59.999Z'),
    open('f2', 'fee', 20, '2027-02-16T04:59:59.999Z', 1),
    open('a1', 'adminFee', 0.5, '2027-01-16T04:59:59.999Z'),
];
const months = (now: string) => buildYearMonths(enrichAll(raw, config, new Date(now)), 2027);

describe('januaryBlock', () => {
    it('suma todo lo de enero cuando trae la cuota de diciembre', () => {
        const block = januaryBlock(months('2026-12-26T15:00:00Z'), '2026-12-26');
        expect(block?.pending).toBe(40.5);
        expect(block?.lines.map((l) => l.pending)).toEqual([20, 20, 0.5]);
    });
    it('desaparece en febrero o sin cuota adelantada', () => {
        expect(januaryBlock(months('2027-02-02T15:00:00Z'), '2027-02-02')).toBeNull();
        const plain = buildYearMonths(enrichAll(raw.filter((c) => c.id !== 'f2'), config, new Date('2026-12-26T15:00:00Z')), 2027);
        expect(januaryBlock(plain, '2026-12-26')).toBeNull();
    });
});
