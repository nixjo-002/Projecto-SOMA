import { quoteChange } from './loan-changes.service';

const loan = {
  id: 'l',
  user_id: 'u',
  group_id: 'g',
  cycle_year: 2027,
  term_months: 3,
  original_amount: '100',
  interest_rate: '5',
  day: 15,
};
const now = new Date('2027-03-01T15:00:00Z');
const rows = [2, 3, 4].flatMap((m) =>
  ['loan_capital', 'loan_interest'].map((type) => {
    const amount = type === 'loan_interest' ? '5' : m === 4 ? '33.34' : '33.33';
    return {
      type,
      id: type + m,
      period: '2027-0' + m,
      due_date: new Date(Date.UTC(2027, m - 1, 15)),
      amount,
      status: m === 2 ? 'paid' : 'pending',
      paid_amount: m === 2 ? amount : '0',
      fine_amount: '0',
    };
  }),
);
it('conserva meses pagados y el interés del mes de Ecuador', () => {
  const q = quoteChange(loan, rows, 0, now);
  expect(q).toMatchObject({
    capital: 6667,
    total: 7167,
    interest: 500,
    waived: 500,
  });
  expect(q.waive.map((r) => r.id)).toEqual(['loan_interest4']);
  expect(q.pay.map((r) => r.id)).toEqual([
    'loan_capital3',
    'loan_interest3',
    'loan_capital4',
  ]);
  expect(
    quoteChange(loan, rows, 0, new Date('2027-03-01T03:00:00Z')).waived,
  ).toBe(1000);
});
it('amplía solo el saldo y cobra interés sobre el original', () => {
  const q = quoteChange(loan, rows, 3, now);
  expect(q.schedule.map((r) => r.capital)).toEqual([2222, 2222, 2223]);
  expect(q).toMatchObject({ term: 4, total: 8167, interest: 1500, extra: 500 });
  expect(() => quoteChange(loan, rows, 11, now)).toThrow();
  expect(() => quoteChange(loan, rows, 2, now)).toThrow();
});
it('bloquea importes alterados, multas, parciales y vencimientos', () => {
  for (const change of [
    { amount: '15' },
    { status: 'partial' },
    { fine_amount: '1' },
    { due_date: new Date(0) },
  ]) {
    expect(() =>
      quoteChange(
        loan,
        rows.map((r, i) => (i === 2 ? { ...r, ...change } : r)),
        0,
        now,
      ),
    ).toThrow();
  }
});
