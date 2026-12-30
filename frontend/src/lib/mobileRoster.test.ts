import { it, expect, vi } from 'vitest';
import { mobileRoster } from './mobileRoster';
const owner = {
  id: 'a',
  first_name: 'Ana',
  last_name: 'Vera',
  status: 'active',
  email: 'test@example.com',
  cedula: '1234567890',
  telefono: '0987654321',
  login_times: ['private'],
};
const extra = { id: 'e', first_name: 'Cuenta María', is_extra_account: true, family_head_id: 'a' };
const group = {
  id: 'g',
  cycle_year: 2027,
  members: [extra, owner, { id: 'b', first_name: 'Luis', last_name: 'Zamora', status: 'settled' }],
};
it('respeta el orden familiar sin entregar datos personales de edición al delegado', async () => {
  const { data } = await mobileRoster(group, 'list', {}, vi.fn(), false);
  expect(data).toMatchObject({ people: [{ name: 'Vera - Ana' }, { short: 'María', head: 'a' }, { id: 'b' }] });
  for (const k of ['email', 'login_times', 'telefono', 'cedula']) expect(JSON.stringify(data)).not.toContain(k);
});
it('no deja que el delegado modifique perfiles, permisos o relaciones', async () => {
  const fetch = vi.fn();
  for (const a of ['candidates', 'edit', 'add', 'remove', 'family', 'manager', 'assign', 'extra', 'soma'])
    expect((await mobileRoster(group, a, { id: 'a' }, fetch, false)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it('no permite reactivar liquidaciones, crear ciclos directos o cambiar al dueño de una cuenta', async () => {
  const fetch = vi.fn();
  for (const [a, input] of [
    ['status', { id: 'b', suspended: false }],
    ['family', { id: 'a', head: 'a', previous: null }],
    ['family', { id: 'e', head: 'b', previous: 'a' }],
    ['remove', { id: 'a' }],
    ['status', { id: 'x', suspended: true, reason: 'test' }],
  ] as const)
    expect((await mobileRoster(group, a, input, fetch, true)).status).toBeGreaterThanOrEqual(400);
  expect(fetch).not.toHaveBeenCalled();
});
it('solo asigna cuotas nuevas con la misma plantilla revisada', async () => {
  const items = [
    { type: 'fee', period: '2027-03', amount: 20, alreadyHas: false },
    { type: 'fee', period: '2027-02', amount: 20, alreadyHas: true },
  ];
  const fetch = vi.fn().mockResolvedValue({ items });
  const { data } = await mobileRoster(group, 'template', { id: 'a' }, fetch, true);
  const input = { id: 'a', version: (data as { version: string }).version, keys: ['fee|2027-03'] };
  expect((await mobileRoster(group, 'assign', { ...input, keys: ['fee|2027-02'] }, fetch, true)).status).toBe(409);
  expect((await mobileRoster(group, 'assign', input, fetch, true)).status).toBe(200);
  expect(fetch).toHaveBeenLastCalledWith('/groups/g/members/a/charges', {
    method: 'POST',
    body: JSON.stringify({ items: [{ type: 'fee', period: '2027-03' }] }),
  });
  items[0].amount = 30;
  expect((await mobileRoster(group, 'assign', input, fetch, true)).status).toBe(409);
});
it('cambia el estado únicamente en el grupo consultado', async () => {
  const fetch = vi.fn().mockResolvedValue({ success: true });
  const result = await mobileRoster(
    group,
    'status',
    { id: 'a', reason: 'Solicitud', suspended: true, groupId: 'otro' },
    fetch,
    false,
  );
  expect(result.status).toBe(200);
  expect(fetch).toHaveBeenCalledWith('/groups/g/members/a/suspension', {
    method: 'POST',
    body: JSON.stringify({ suspended: true, reason: 'Solicitud' }),
  });
});
it('distingue al aval de la familia y vuelve a comprobar su elegibilidad', async () => {
  const detail = {
    group: { id: 'g' },
    members: [
      { id: 'a', guarantorId: null, canGuarantee: { eligible: true } },
      { id: 'b', canGuarantee: { eligible: true } },
    ],
  };
  const fetch = vi.fn().mockResolvedValue(detail);
  const input = { id: 'a', previous: null, guarantee: 'b' };
  expect((await mobileRoster(group, 'guarantor', input, fetch, false)).status).toBe(403);
  expect((await mobileRoster(group, 'guarantor', { ...input, guarantee: 'a' }, fetch, true)).status).toBe(400);
  expect((await mobileRoster(group, 'guarantor', input, fetch, true)).status).toBe(200);
  expect(fetch).toHaveBeenLastCalledWith('/groups/g/members/a/guarantor', {
    method: 'POST',
    body: JSON.stringify({ guarantorId: 'b' }),
  });
  detail.members[1].canGuarantee.eligible = false;
  expect((await mobileRoster(group, 'guarantor', input, fetch, true)).status).toBe(400);
});

it('separa sugerencias de responsables y limita los datos del panel de familias', async () => {
  const fetch = vi.fn().mockResolvedValue({
    group: { id: 'g' },
    members: [{ id: 'a', isNew: true, guarantorId: null }],
    suggestions: [{ userId: 'a', headId: 'b' }],
  });
  const { data } = await mobileRoster(group, 'families', {}, fetch, false);
  expect(data).toMatchObject({
    people: expect.arrayContaining([expect.objectContaining({ id: 'a', suggestion: 'b', head: null, isNew: true })]),
  });
  expect(JSON.stringify(data)).not.toContain(owner.telefono);
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/groups/g/responsibilities');
});
