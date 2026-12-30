import { expect, it, vi } from 'vitest';
import { mobileCapital } from './mobileCapital';
const group = { id: 'g', cycle_year: 2025 };
const books = {
  enabled: true,
  cycleYear: 2025,
  members: [{ userId: 'm', status: 'active' }],
  ventures: [{ id: 'a', kind: 'activity' }],
};
const row = { id: 'r', status: 'approved', freeNow: 10, remaining: 7 };
const call = (action: string, input: Record<string, unknown>, data = books) => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(data)
    .mockResolvedValueOnce([row])
    .mockResolvedValue({ success: true });
  return { fetch, result: mobileCapital(group, action, input, fetch, false) };
};
it('no permite a un socio reconfigurar las bolsas', async () => {
  const { fetch, result } = call('settings', {});
  expect((await result).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it('limita cada entrega al retiro del grupo y al saldo libre', async () => {
  const payment = { id: 'r', amount: 7, method: 'cash', idempotencyKey: 'delivery-test' };
  for (const patch of [{ id: 'otro' }, { amount: 7.01 }, { amount: -1 }, { method: 'x' }, { amount: 1.001 }]) {
    const { fetch, result } = call('deliver', { ...payment, ...patch });
    expect((await result).status).toBeGreaterThanOrEqual(400);
    expect(fetch).toHaveBeenCalledTimes(2);
  }
  const { fetch, result } = call('deliver', payment);
  expect((await result).status).toBe(200);
  expect(fetch).toHaveBeenLastCalledWith(
    '/extra-savings/group/g/withdrawals/r/deliver',
    expect.objectContaining({ method: 'POST' }),
  );
});
it('comprueba ciclo, socio y fecha de depósito y excluye campos ajenos', async () => {
  const deposit = { userId: 'm', day: '2025-01-02', amount: 5, intakeId: 'otro' };
  for (const patch of [{ day: '2024-12-31' }, { day: '2025-02-30' }, { userId: 'otro' }]) {
    expect((await call('deposit', { ...deposit, ...patch }).result).status).toBe(400);
  }
  const { fetch, result } = call('deposit', deposit);
  expect((await result).status).toBe(200);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    userId: 'm',
    amount: 5,
    paidAt: '2025-01-02T12:00:00-05:00',
  });
});
it('rechaza ventas de otras actividades y movimientos tras el cierre', async () => {
  expect((await call('sales', { id: 'otro' }).result).status).toBe(409);
  const fetch = vi.fn().mockResolvedValue({ ...books, cycleClosed: true });
  expect((await mobileCapital(group, 'sell', { id: 'a' }, fetch, true)).status).toBe(409);
  expect(fetch).toHaveBeenCalledTimes(1);
});
