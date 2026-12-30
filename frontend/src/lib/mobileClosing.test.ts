import { it, expect, vi } from 'vitest';
import { mobileClosing } from './mobileClosing';
const id = 'aaaa0000-1234-4123-9123-000000000000';
const other = 'bbbb0000-1234-4123-9123-000000000000';
const charge = 'cccc0000-1234-4123-9123-000000000000';
const g = { id: 'g', cycle_year: 2027, members: [{ id }, { id: other }] };
const day = '2027-01-01';
const scenario = { distribution: [], totalInterest: 0, feeFund: 0, agasajoFund: 0 };
function annual() {
  const ledger = {
    userId: id,
    feeRefund: 70,
    agasajoRefund: 0,
    interestRefund: 5,
    remaining: 55,
    paid: 20,
    entitlement: 75,
    outstandingDebt: 9,
    fundDebited: 8,
  };
  const data = {
    year: 2027,
    members: [ledger],
    cashAvailable: 100,
    selectedUserIds: [],
    mode: 'none',
    status: 'frozen',
    totals: { entitlement: 75, paid: 20, remaining: 55 },
    payouts: [],
  };
  const fetch = vi.fn(async (path: string) =>
    path.endsWith('/distribution/2027') ? { year: 2027, current: scenario, future: scenario } : data,
  );
  return { ledger, data, fetch };
}
it('preserva deuda y descuentos sin volver a restarlos y comprueba el año', async () => {
  const { fetch, data } = annual();
  const r = await mobileClosing(g, 'annual', {}, fetch, false);
  expect(r.data).toMatchObject({ year: 2027, members: [{ total: 75, remaining: 55, debt: 9, debited: 8 }] });
  data.year = 2026;
  expect((await mobileClosing(g, 'annual', {}, fetch, true)).status).toBe(409);
});
it('bloquea entregas desactualizadas antes de solicitar el registro', async () => {
  const { ledger, fetch } = annual();
  const { data } = await mobileClosing(g, 'annual', {}, fetch, false);
  ledger.remaining = 40;
  expect(
    (await mobileClosing(g, 'payout', { version: (data as { version: string }).version, id }, fetch, false))
      .status,
  ).toBe(409);
  expect(fetch).toHaveBeenCalledTimes(3);
});
it('mantiene las acciones reservadas y valida el corte', async () => {
  const fetch = vi.fn();
  for (const a of ['aval', 'notify', 'retry', 'report'])
    expect((await mobileClosing(g, a, { id }, fetch, false)).status).toBe(403);
  expect((await mobileClosing(g, 'member', { id, day: '2027-02-29' }, fetch, false)).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
it('solo cruza ahorros expresamente elegidos y rechaza cargos ajenos', async () => {
  const fetch = vi.fn(async (path: string, init?: RequestInit) =>
    init
      ? JSON.parse(String(init.body))
      : path === '/charges/group/g'
        ? [
            {
              id: charge,
              user_id: id,
              type: 'fee',
              amount: 10,
              status: 'pending',
              due_date: '2027-01-20',
              period: '2027-01',
            },
          ]
        : path.endsWith('/failed-months')
          ? { members: [] }
          : [],
  );
  const { data } = await mobileClosing(g, 'member', { id, day }, fetch, false);
  const run = (people: string[], charges = [charge]) =>
    mobileClosing(
      g,
      'settle-preview',
      { version: (data as { version: string }).version, id, day, charges, people },
      fetch,
      false,
    );
  expect((await run([])).data).toMatchObject({ step: 'preview', linkedUserIds: [id], chargeIds: [charge] });
  expect((await run([other])).data).toMatchObject({ linkedUserIds: [id, other] });
  expect((await run([id])).status).toBe(400);
  expect((await run([], [other])).status).toBe(400);
});
