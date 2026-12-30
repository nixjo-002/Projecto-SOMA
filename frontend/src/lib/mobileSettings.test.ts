import { it, expect, vi } from 'vitest';
import { mobileSettings } from './mobileSettings';
const group = {
  id: 'g',
  cycle_year: 2027,
  modules_config: {
    fees: {
      enabled: true,
      amount: '20',
      paymentDayOfMonth: '15',
      skipDecember: true,
      fineType: 'none',
      other: 'keep',
    },
    adminFee: { enabled: true, amount: '0.5' },
    welcome: { enabled: true },
  },
};
const read = async () =>
  (await mobileSettings(group, 'read', { key: 'fees' }, vi.fn(), true)).data as {
    values: Record<string, unknown>;
    version: string;
  };
it('actualiza solo la cuota y conserva las claves ocultas y otros módulos', async () => {
  const fetch = vi.fn().mockResolvedValue({ success: true });
  const d = await read();
  const result = await mobileSettings(
    group,
    'save',
    { ...d, key: 'fees', values: { ...d.values, amount: '22', other: 'drop', adminFee: false } },
    fetch,
    true,
  );
  expect(result.status).toBe(200);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    ...group.modules_config,
    fees: { ...group.modules_config.fees, amount: '22' },
  });
});
it('impide sobreescrituras antiguas, cambios delegados y días inválidos', async () => {
  const fetch = vi.fn();
  const d = await read();
  const input = { ...d, key: 'fees' };
  expect((await mobileSettings(group, 'save', input, fetch, false)).status).toBe(403);
  expect((await mobileSettings(group, 'save', { ...input, version: 'old' }, fetch, true)).status).toBe(409);
  for (const patch of [
    { paymentDayOfMonth: 32 },
    { amount: '0' },
    { fineType: 'step_cumulative' },
    { fineType: 'toString' },
  ])
    expect(
      (await mobileSettings(group, 'save', { ...input, values: { ...d.values, ...patch } }, fetch, true)).status,
    ).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
it('respeta el bloqueo de capital y protege datos ajenos a configuración', async () => {
  const fetch = vi.fn();
  const locked = { ...group, capital_books_locked_since: '2027-02-01', members: [{ cedula: 'secret' }] };
  expect(JSON.stringify(await mobileSettings(locked, 'summary', {}, fetch, true))).not.toContain('secret');
  const d = await mobileSettings(locked, 'read', { key: 'capital' }, fetch, true);
  expect(
    (await mobileSettings(locked, 'save', { key: 'capital', ...(d.data as object) }, fetch, true)).status,
  ).toBe(409);
  expect(fetch).not.toHaveBeenCalled();
});

it('mantiene el destino y los topes de comprobantes al activar y permite retirar el tope', async () => {
  const raw = {
    enabled: false,
    dailyCap: 25,
    maxAmount: 30,
    destinationAccount: '00001234',
    destinationName: 'Prueba',
  };
  const fetch = vi.fn().mockResolvedValue(raw);
  const key = 'receipts';
  const read = await mobileSettings(group, 'read', { key }, fetch, true);
  const input = {
    key,
    ...(read.data as object),
    values: { ...raw, enabled: true, maxAmount: '', dailyCap: '30', extra: true },
  };
  expect((await mobileSettings(group, 'save', input, fetch, true)).status).toBe(200);
  expect(fetch).toHaveBeenLastCalledWith('/groups/g/receipt-automation', {
    method: 'POST',
    body: expect.any(String),
  });
  expect(JSON.parse(fetch.mock.calls.at(-1)![1].body)).toEqual({
    ...raw,
    enabled: true,
    dailyCap: 30,
    maxAmount: null,
  });
});
it('bloquea reglas anuales después de aprobar el cierre', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue({
      policy: { thresholdPercent: 65, bonusPercent: 10, suspensionRetentionPercent: 25 },
      locked: true,
    });
  const read = await mobileSettings(group, 'read', { key: 'annual' }, fetch, true);
  expect(
    (await mobileSettings(group, 'save', { key: 'annual', ...(read.data as object) }, fetch, true)).status,
  ).toBe(409);
  expect(fetch.mock.calls.every((args) => args.length === 1)).toBe(true);
});
it('exige una decisión explícita para desvincular un chat', async () => {
  const fetch = vi.fn().mockResolvedValue({ linked: true, linkCode: 'privado' });
  const read = await mobileSettings(group, 'read', { key: 'chat' }, fetch, false);
  expect(JSON.stringify(read)).not.toContain('privado');
  expect(
    (await mobileSettings(group, 'save', { key: 'chat', ...(read.data as object) }, fetch, true)).status,
  ).toBe(400);
});
