import { expect, it } from 'vitest';
import { paymentFamily, paymentBatch, paymentLines } from './mobilePayment';

const now = new Date('2027-01-10T13:00:00Z');
const line = { id: 'a', type: 'fee', label: 'Cuota mensual', day: '2027-01-10', period: '2027-01', base: 2000, fine: 100 };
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

it('solo reparte entre vínculos vigentes y exige cubrir al remitente', () => {
  const members = ['h', 'm', 's', 'otro'].map(id => ({
    id, first_name: id, phone: '0999999999', family_head_id: ['m', 's'].includes(id) ? 'h' : null,
  }));
  const lines = (id: string) => [{ ...line, id }];
  const family = paymentFamily(members, 'm', lines);
  expect(family?.people.map(p => p.id)).toEqual(['h', 's']);
  expect(paymentFamily(members.slice(1), 'm', lines)).toBeUndefined();
  const own = { ...item, id: 'm', owner: 'm', cents: 2100 };
  const other = { ...item, id: 's', owner: 's', cents: 1000 };
  const pay = (items: typeof own[], head = 'h', intakeId?: string) =>
    paymentBatch({ items, total: items.reduce((n, i) => n + i.cents, 0), familyHead: head, intakeId },
      lines('m'), receipts, 'g', 'm', now, family);
  expect(pay([own, other])).toMatchObject({ expectedFamilyHeadId: 'h',
    charges: [{ expectedOwnerId: 'm' }, { expectedOwnerId: 's' }] });
  expect(pay([other])).toBeNull();
  expect(pay([{ ...own, cents: 2099 }, other])).toBeNull();
  expect(pay([own, other], 'otro')).toBeNull();
  expect(pay([own, other], 'h', 'r')).toBeNull();
  expect(pay([own, { ...other, owner: 'h' }])).toBeNull();
  expect(pay([own, other, other])).toBeNull();
});
