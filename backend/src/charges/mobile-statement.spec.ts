import { cycleLedger, mobileLedger } from './mobile-statement';
import type { CashEntryInput } from './cash-statement';

function row(
  at: string,
  amount: number,
  kind: CashEntryInput['kind'] = 'payment',
): CashEntryInput {
  return {
    at,
    amount,
    kind,
    month: at.slice(0, 7),
    day: at.slice(0, 10),
    id: at,
    title: 'Prueba',
  };
}

it('lleva el anticipo a apertura sin inflar enero y separa cobros posteriores', () => {
  const result = cycleLedger(
    [
      row('2027-01-01T04:59:59.000', 92),
      row('2027-01-01T05:00:00.000', -12, 'investment'),
      row('2027-01-02T00:00:00.000', 5.01, 'sale'),
      row('2027-12-31T20:00:00.000', -10, 'withdrawal'),
      row('2028-01-01T05:00:00.000', 1),
    ],
    2027,
  );
  expect(result.months[0]).toMatchObject({
    opening: 92,
    closing: 85.01,
    income: 5.01,
    outflow: 12,
  });
  expect(result.entries[0].balanceAfter).toBe(80);
  expect(result.entries[1].day).toBe('2027-01-01');
  expect(result.physical).toBe(76.01);
  expect(result.balance).toBe(75.01);
  expect(result.months).toHaveLength(12);
});

it('suma ventas e inversiones al historial con el corte mensual de Ecuador', async () => {
  const db = {
    query: jest
      .fn()
      .mockResolvedValueOnce({ rows: [{ cycle_year: 2027 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            kind: 'investment',
            id: 'i',
            amount: '-3.40',
            at: '2027-01-02T15:00:00.000',
            title: 'Actividad',
          },
          {
            kind: 'sale',
            id: 's',
            amount: '0.50',
            at: '2027-02-01T03:00:00.000',
            title: 'Venta',
          },
        ],
      }),
  };
  const { ledger } = await mobileLedger(db, 'g', 2027, () =>
    Promise.resolve([row('2027-01-01T01:00:00.000', 10)]),
  );
  expect(ledger.months[0]).toMatchObject({
    opening: 10,
    income: 0.5,
    outflow: 3.4,
    closing: 7.1,
  });
  expect(ledger.months[1]).toMatchObject({ opening: 7.1, income: 0 });
});
