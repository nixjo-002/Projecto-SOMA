import { expect, it, vi } from 'vitest';
import { mobilePortfolio } from './mobilePortfolio';
const group = {
  id: 'g',
  cycle_year: 2026,
  modules_config: {
    loans: { enabled: true, interestRate: 5, maxAmount: 500, fineType: 'percentage_fixed', finePercentage: 10 },
  },
  members: [{ id: 'm', status: 'active', first_name: 'Ana', last_name: 'Vera' }],
};
const loan = {
  id: 'abc',
  user_id: 'm',
  status: 'active',
  amount: 100,
  original_amount: 100,
  term_months: 1,
  interest_rate: 5,
  created_at: '2026-05-01T15:00:00Z',
};
const capital = {
  id: 'c',
  loan_id: 'abc',
  user_id: 'm',
  type: 'loan_capital',
  amount: 100,
  period: '2026-06',
  due_date: '2026-06-16T04:59:59Z',
  status: 'pending',
  paid_amount: 0,
};
const interest = { ...capital, id: 'i', type: 'loan_interest', amount: 5 };
function mock(fees: unknown[] = [capital, interest], date = '2026-07-01T13:00:00Z', available = 400) {
  return vi.fn(async (path: string, options?: RequestInit) => {
    if (options) return { success: true };
    if (path === '/loans/group/g') return [loan];
    if (path === '/charges/group/g') return fees;
    if (path === '/time') return { systemTime: date };
    if (path.endsWith('/liquidity')) return { availableLiquidity: available };
    if (path.endsWith('view=results')) return { year: 2026, loans: { interest: 2, expected: 3 } };
    throw Error(path);
  });
}
async function list(f = mock()) {
  const result = await mobilePortfolio(group, 'list', {}, f);
  expect(result.status).toBe(200);
  return result.data as { loans: { revision: string; overdue: number }[]; collections: number[] };
}
it('agrupa capital, interés y multa aunque el mes actual no tenga cuota', async () => {
  const data = await list();
  expect(data).toMatchObject({
    period: '2026-07',
    capital: 100,
    loans: [{ name: 'Vera - Ana', overdue: 105.5 }],
    interest: { paid: 2, expected: 3 },
  });
});
it('separa la fecha de Caja, el abono y la multa y protege los pagos frente a eliminación o cambio de plazo', async () => {
  const f = mock([
    capital,
    { ...interest, paid_amount: 2.5, fine_amount: 0.5, status: 'partial', loan_collections: { '2026-05': 2 } },
  ]);
  const data = await list(f);
  expect(data.collections[4]).toBe(2);
  expect(data.collections[5]).toBe(0);
  const input = { id: loan.id, revision: data.loans[0].revision, months: 2 };
  expect((await mobilePortfolio(group, 'delete', input, f)).status).toBe(409);
  expect((await mobilePortfolio(group, 'restructure', input, f)).status).toBe(400);
  expect(f.mock.calls.every((c) => !c[1])).toBe(true);
});
it('revisa el nuevo plazo desde la fecha del contrato y rechaza cambios posteriores', async () => {
  const data = await list();
  const input = { id: loan.id, revision: data.loans[0].revision, months: 3 };
  const result = await mobilePortfolio(group, 'reschedule', input, mock());
  expect(result.data).toMatchObject({
    rows: [
      { period: '2026-06', capital: 33.33 },
      { period: '2026-07', capital: 33.33 },
      { period: '2026-08', capital: 33.34 },
    ],
    totalInterest: 15,
  });
  expect((await mobilePortfolio(group, 'restructure', input, mock([{ ...capital, paid_amount: 1 }]))).status).toBe(
    409,
  );
  expect((await mobilePortfolio(group, 'delete', { ...input, id: 'other' }, mock())).status).toBe(409);
});
it('impide solapes, préstamos fuera de ciclo e importes que superan la liquidez', async () => {
  const body = { amount: 100, member: 'm', months: 3 };
  expect((await mobilePortfolio(group, 'preview', body, mock(undefined, '2026-05-02T13:00:00Z'))).status).toBe(
    400,
  );
  expect((await mobilePortfolio(group, 'preview', body, mock([], '2026-11-02T13:00:00Z'))).status).toBe(400);
  const result = await mobilePortfolio(group, 'preview', body, mock());
  const revision = (result.data as { revision: string }).revision;
  expect(result.data).toMatchObject({ total: 115, rate: 5 });
  expect((await mobilePortfolio(group, 'create', { ...body, revision }, mock([], undefined, 150))).status).toBe(
    409,
  );
  expect((await mobilePortfolio(group, 'create', { ...body, revision }, mock([], undefined, 90))).status).toBe(
    400,
  );
  const f = mock();
  await mobilePortfolio(group, 'create', { ...body, revision, interestRate: 0, groupId: 'other' }, f);
  expect(JSON.parse(String(f.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
    groupId: 'g',
    userId: 'm',
    amount: 100,
    interestRate: 5,
  });
});
