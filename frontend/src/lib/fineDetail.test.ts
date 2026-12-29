import { expect, it } from 'vitest';
import { fineDetail } from './fineDetail';

const now = new Date('2026-06-17T16:00:00Z');
const config = { fees: { fineType: 'daily_simple', fineDailyPercentage: 1 },
  loans: { fineType: 'percentage_fixed', finePercentage: 10 } };
const charge = { id: 'a', type: 'fee', amount: 20, period: '2026-06', status: 'partial',
  paid_amount: 6, fine_amount: 1, due_date: '2026-06-15T17:00:00Z' };

it('separa la multa cobrada del saldo y explica solo la pendiente', () => {
  expect(fineDetail(charge, config, now)).toMatchObject({
    paid: 1, pending: 0.30, days: 2, steps: [{ formula: '$15.00 × 1% × 2', amount: 0.30 }],
  });
  expect(fineDetail({ ...charge, status: 'paid', paid_amount: 21 }, config, now))
    .toMatchObject({ paid: 1, pending: 0, steps: [] });
});

it('una multa registrada no genera otra multa', () => {
  expect(fineDetail({ ...charge, type: 'fine', fine_amount: 0, period: '2026-06-multa-fee' }, config, now))
    .toMatchObject({ paid: 6, pending: 14, steps: [], period: '2026-06' });
});

it('muestra la multa del interés pendiente y omite el capital vencido', () => {
  const part = { ...charge, fine_amount: 0 };
  expect(fineDetail({ ...part, type: 'loan_interest' }, config, now)?.pending).toBe(1.4);
  expect(fineDetail({ ...part, type: 'loan_capital' }, config, now)).toBeNull();
});
