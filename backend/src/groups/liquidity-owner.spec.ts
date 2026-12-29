import type { PoolClient } from 'pg';
import { changeOwners, assertSameOwner } from './liquidity-owner';

const a = { owner_id: '1', description: 'Pasajes' };
const b = { owner_id: '2', description: 'Pasajes' };
const old = { owner_id: null, description: 'Pasajes' };
it('permite conceptos distintos de una persona', () => {
  expect(() =>
    assertSameOwner([a, { ...a, description: 'Materiales' }]),
  ).not.toThrow();
});
it('separa responsables y registros anteriores al bloquear un pago', () => {
  expect(() => assertSameOwner([a, b])).toThrow();
  expect(() => assertSameOwner([a, old])).toThrow();
  expect(() =>
    assertSameOwner([old, { ...old, description: ' pasajes ' }]),
  ).not.toThrow();
  expect(() =>
    assertSameOwner([old, { ...old, description: 'Materiales' }]),
  ).toThrow();
});

it('rechaza un pago abierto antes de cambiar la persona, incluso para una sola salida', () => {
  expect(() => assertSameOwner([a], '2')).toThrow();
  expect(() => assertSameOwner([a], null)).toThrow();
  expect(() => assertSameOwner([old], '1')).toThrow();
  expect(() => assertSameOwner([a], '1')).not.toThrow();
});

describe('asignación de salidas', () => {
  const items = [
    { id: 'x', ownerId: null, paidCents: 755 },
    { id: 'y', ownerId: 'old', paidCents: 0 },
  ];
  const x = { id: 'x', owner_id: null, paid_amount: '7.55' };
  const y = { id: 'y', owner_id: 'old', paid_amount: '0.00' };
  it.each([
    { rows: [x] },
    { rows: [x, { ...y, owner_id: 'other' }] },
    { rows: [{ ...x, paid_amount: '7.56' }, y] },
  ])('rechaza todo el lote si cambió una salida', async ({ rows }) => {
    const query = jest.fn().mockResolvedValue({ rows });
    await expect(
      changeOwners({ query } as unknown as PoolClient, 'g', 'person', items),
    ).rejects.toThrow('Cambió una salida');
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('bloquea antes de actualizar únicamente el responsable', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [y, x] })
      .mockResolvedValueOnce({ rowCount: 2 });
    await expect(
      changeOwners({ query } as unknown as PoolClient, 'g', 'person', items),
    ).resolves.toEqual({ changed: 2 });
    expect(query.mock.calls[0][0]).toContain('FOR UPDATE');
    expect(query.mock.calls[1][0]).toMatch(/SET owner_id=\$3\s+WHERE/);
    expect(query.mock.calls[1][1]).toEqual(['g', ['x', 'y'], 'person']);
  });
});
