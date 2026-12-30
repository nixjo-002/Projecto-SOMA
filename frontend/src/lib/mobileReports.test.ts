import { it, expect, vi } from 'vitest';
import { mobileReports } from './mobileReports';
const group = { id: 'g', cycle_year: 2027 };
const a = {
  id: 'a',
  amount: '15',
  paid_amount: '3',
  type: 'out',
  owner_id: 'm',
  date: '2027-02-15',
  description: 'A',
};
const b = { ...a, id: 'b', date: '2027-01-12' };
function mock(...values: unknown[]) {
  const fn = vi.fn<(path: string, options?: RequestInit) => Promise<unknown>>();
  for (const v of values) fn.mockResolvedValueOnce(v);
  return fn;
}
it('usa el ciclo del grupo y no expone las notas de los comprobantes', async () => {
  const report = {
    year: 2027,
    at: '2027-02-01T01:00:00Z',
    months: Array.from({ length: 12 }, (_, i) => ({
      month: '2027-' + String(i + 1).padStart(2, '0'),
      income: 0,
      outflow: 0,
      opening: 20,
      closing: 20,
    })),
    entries: [{ month: '2027-01', kind: 'loan', amount: -50, detail: 'privado' }],
    physical: 20,
    capital: 20,
    after: 0,
    chargeCoverage: [],
    transfers: [{ month: '2027-01', amount: '3' }],
  };
  const f = mock(report);
  const result = await mobileReports(group, 'summary', { year: 2025 }, f);
  expect(f).toHaveBeenCalledWith('/charges/group/g/cash-statement/2027?report=1');
  expect(result.data).toMatchObject({
    today: '2027-01-31',
    months: expect.arrayContaining([expect.objectContaining({ lent: 50, transferred: 3 })]),
  });
  expect(JSON.stringify(result.data)).not.toContain('privado');
  expect((await mobileReports(group, 'summary', {}, mock({ ...report, year: 2025 }))).status).toBe(502);
});
it('valida fecha de Ecuador, importe y responsable antes de escribir', async () => {
  const f = mock({ success: true });
  const input = {
    type: 'out',
    day: '2027-02-27',
    description: 'Salida',
    amount: 10,
    recoverable: true,
    externalName: 'Persona',
  };
  for (const patch of [
    { day: '2027-02-29' },
    { day: '2028-01-01' },
    { amount: -1 },
    { amount: 1.001 },
    { externalName: '' },
  ]) {
    expect((await mobileReports(group, 'movement', { ...input, ...patch }, f)).status).toBe(400);
  }
  expect(f).not.toHaveBeenCalled();
  await mobileReports(group, 'movement', input, f);
  expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toMatchObject({
    date: '2027-02-27T17:00:00.000Z',
    period: '2027-02',
    amount: 10,
  });
});
it('reparte primero la salida más antigua y rechaza un segundo intento tras un abono', async () => {
  const input = { ids: ['a', 'b'], owner: 'm', amount: 15 };
  const result = await mobileReports(group, 'preview', input, mock([a, b]));
  expect(result.data).toMatchObject({
    shares: [
      { id: 'b', amount: 12 },
      { id: 'a', amount: 3 },
    ],
  });
  const revision = (result.data as { revision: string }).revision;
  for (const rows of [[a, { ...b, paid_amount: '5' }], [a, { ...b, owner_id: 'c' }], [a]]) {
    const f = mock(rows);
    expect((await mobileReports(group, 'repay', { ...input, revision }, f)).status).toBe(409);
    expect(f).toHaveBeenCalledTimes(1);
  }
  const f = mock([a, b], { success: true });
  await mobileReports(group, 'repay', { ...input, revision }, f);
  expect(f.mock.calls[1][0]).toBe('/groups/g/liquidity/movements/pay-many');
  expect((await mobileReports(group, 'repay', { ...input, revision, userId: 'new' }, mock([a, b]))).status).toBe(
    409,
  );
});
it('bloquea eliminación de egresos abonados, cambios de dueño obsoletos y reversiones de otro grupo', async () => {
  expect((await mobileReports(group, 'remove', { ids: ['a'], amount: 15, paid: 3 }, mock([a]))).status).toBe(409);
  expect(
    (await mobileReports(group, 'undo', { ids: ['a'], amount: 15, paid: 3, payment: 'other' }, mock([a]))).status,
  ).toBe(409);
  const before = [{ id: 'a', ownerId: 'm', paidCents: 300 }];
  expect(
    (await mobileReports(group, 'assign', { ids: ['a'], before, memberId: 'x' }, mock([{ ...a, owner_id: 'y' }])))
      .status,
  ).toBe(409);
  const f = mock([a], { success: true });
  await mobileReports(group, 'assign', { ids: ['a'], before, memberId: 'x' }, f);
  expect(f.mock.calls[1][0]).toBe('/groups/g/liquidity/movements/assign-owner');
});
it('un ajuste de proyección nunca se envía a movimientos de Caja', async () => {
  const f = mock({ success: true });
  await mobileReports(
    group,
    'simulate',
    { day: '2027-12-31', description: 'Proyección', amount: -5, target: 'planned' },
    f,
  );
  expect(f.mock.calls[0][0]).toBe('/charges/group/g/interest-adjustments');
});
