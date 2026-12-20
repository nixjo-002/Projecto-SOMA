import { results } from './group-results';
const loans = {
  count: 1,
  returned: '99.98',
  billed: '99.98',
  pending: '0',
  interest: '7.55',
  expected: '1',
  missing: 0,
};
it('separa desembolsos, cobros y diferencias de emisión sin inventar deuda', () => {
  const r = results(
    2027,
    [
      { period: '2026-12', kind: 'voucher', amount: '15.01' },
      { period: '2027-01', kind: 'lent', amount: '100' },
      { period: '2027-01', kind: 'recovery', amount: '0.09' },
    ],
    loans,
    [],
  );
  expect(r.months).toHaveLength(13);
  expect(r.inflows).toBe(15.1);
  expect(r.capitalDifference).toBe(0.02);
  expect(r.loans).toMatchObject({ pending: 0, interest: 7.55, lent: 100 });
});
it('recupera costo antes de utilidad y distingue pendientes de archivadas', () => {
  const r = results(2027, [], loans, [
    { cost: '10', collected: '2', funded: '10', status: 'active' },
    { cost: '10', collected: '4', funded: '9', status: 'archived' },
    { cost: '10', collected: '13', funded: '10', status: 'active' },
    { cost: '0', collected: '1', funded: '0', status: 'active' },
  ]);
  expect(r.activities).toMatchObject({
    invested: 30,
    recovered: 16,
    gain: 4,
    loss: 6,
    exposed: 8,
  });
  expect(r.missing).toBe(1);
});

it('suma capital pendiente y actividades abiertas sin intereses ni pérdidas archivadas', () => {
  const r = results(2027, [], { ...loans, pending: '50.01' }, [
    { cost: '20', collected: '7.99', funded: '20', status: 'active' },
    { cost: '90', collected: '0', funded: '90', status: 'archived' },
  ]);
  expect(r.inUse).toBe(62.02);
});
