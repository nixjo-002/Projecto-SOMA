import { personalReturns } from './member-history';
import type { VentureInput } from './capital-books';

const loan: VentureInput = {
  id: 'private-id',
  kind: 'loan',
  principalCents: 10000,
  fundings: [
    { userId: 'me', bucket: 'fee', cents: 2500 },
    { userId: 'other', bucket: 'fee', cents: 5000 },
    { userId: null, bucket: 'soma', cents: 2500 },
  ],
  capitalReturnedCents: 5000,
  interestReturnedCents: 500,
};
const receipt = {
  day: '2027-05-01',
  capital: '50',
  interest: '5',
  collected: '0',
};
it('reparte recuperaciones entre socios y SOMA sin exponer terceros', () => {
  const result = personalReturns(loan, 'me', [receipt], 'Préstamo 1');
  expect(result).toEqual([
    {
      day: receipt.day,
      kind: 'return',
      operation: 'Préstamo 1',
      bucket: 'fee',
      amount: 12.5,
      earned: 1.25,
    },
  ]);
});
it('atribuye el último centavo según el acumulado, sin redondear dos veces', () => {
  const v = { ...loan, capitalReturnedCents: 2, interestReturnedCents: 0 };
  const one = { ...receipt, capital: '0.01', interest: '0' };
  const rows = personalReturns(
    v,
    'other',
    [one, { ...one, day: '2027-05-02' }],
    'Préstamo 1',
  );
  expect(rows?.reduce((s, r) => s + r.amount, 0)).toBe(0.01);
});
it('separa costo y ganancia de la venta que termina de cubrir una actividad', () => {
  const v: VentureInput = {
    ...loan,
    kind: 'activity',
    capitalReturnedCents: 10000,
    interestReturnedCents: 2000,
  };
  const first = { ...receipt, capital: '0', interest: '0', collected: '60' };
  const rows = personalReturns(
    v,
    'me',
    [first, { ...first, day: '2027-05-10' }],
    'Feria',
  );
  expect(rows?.map((r) => [r.amount, r.earned])).toEqual([
    [15, 0],
    [10, 5],
  ]);
});
it('omite una serie sin respaldo suficiente', () => {
  expect(personalReturns(loan, 'me', [], 'Préstamo 1')).toBeNull();
  expect(
    personalReturns(
      { ...loan, fundings: loan.fundings.slice(1) },
      'other',
      [receipt],
      'Préstamo 1',
    ),
  ).toBeNull();
});
