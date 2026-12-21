import { expect, it } from 'vitest';
import { paymentBatch, paymentLines } from './mobilePayment';

const now = new Date('2027-01-10T13:00:00Z');
const line = { id: 'a', label: 'Cuota mensual', day: '2027-01-10', period: '2027-01', base: 2000, fine: 100 };
const item = { id: 'a', cents: 2055, base: 2000, fine: 100 };
const receipts = [{ intakeId: 'r', parsed: { bankName: 'Banco', transactionId: 'TR', amount: 20.55 } }];
const batch = (body: unknown) => paymentBatch(body, [line, { ...line, id: 'b' }], receipts, 'g', 'm', now);
it('excluye otros socios y cargos pagados, resta solo el abono al capital', () => {
  const c = { id: 'a', user_id: 'm', amount: 20, paid_amount: 6, fine_amount: 1, due_date: '2027-01-15T12:00:00Z', type: 'fee', period: '2027-01', status: 'partial' };
  expect(paymentLines([c, { ...c, user_id: 'other' }, { ...c, status: 'paid' }], [], {}, 'm', now)).toEqual([{ ...line, day: '2027-01-15', base: 1500, fine: 0 }]);
});
it('aplica primero la base y vincula únicamente los datos bancarios del servidor', () => {
  expect(batch({ total: 2055, intakeId: 'r', items: [item], transactionId: 'otro' })).toMatchObject({
    expectedMemberId: 'm', groupId: 'g', intakeId: 'r', transactionId: 'TR',
    charges: [{ id: 'a', amount: 20.55, fine: 0.55, expectedFineCents: 100, expectedBaseCents: 2000 }],
  });
  expect(batch({ total: 1050, items: [{ ...item, cents: 1050 }] })?.charges[0].fine).toBe(0);
});
it('rechaza desfases, duplicados, comprobantes ajenos y cargos alterados', () => {
  for (const body of [
    { total: 2056, items: [item] }, { total: 4110, items: [item, item] },
    { total: 2055, items: [item], intakeId: 'otro' }, { total: 1, items: [{ ...item, cents: 1 }], intakeId: 'r' },
    ...[{ id: 'otro' }, { fine: 0 }, { base: 3000 }, { cents: 2055.1 }].map(value => ({ total: 2055, items: [{ ...item, ...value }] })),
  ]) expect(batch(body)).toBeNull();
});
