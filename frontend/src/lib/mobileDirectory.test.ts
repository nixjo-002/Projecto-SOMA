import { it, expect, vi } from 'vitest';
import { mobileDirectory, directoryReads, directoryWrites } from './mobileDirectory';
const id = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const row = {
  id,
  first_name: 'Ana',
  last_name: 'Vera',
  is_active: true,
  cedula: '1234567890',
  telefono: '123',
  email: 'a@example.org',
  group_names: [],
  secret: 'private',
};
it('deniega todas las operaciones al delegado', async () => {
  const fetch = vi.fn();
  for (const action of [...directoryReads, ...directoryWrites])
    expect((await mobileDirectory(action, {}, fetch, false)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it('no devuelve columnas privadas ni acepta cuentas modificadas o duplicadas', async () => {
  const fetch = vi.fn().mockResolvedValue([row]);
  const { data } = await mobileDirectory('accounts', {}, fetch, true);
  expect(data).toMatchObject([{ name: 'Vera - Ana' }]);
  expect(JSON.stringify(data)).not.toContain('private');
  expect((await mobileDirectory('bulk-delete', { selected: [{ id, version: 'old' }] }, fetch, true)).status).toBe(
    409,
  );
  expect(
    (
      await mobileDirectory(
        'bulk-suspend',
        { selected: [...(data as object[]), ...(data as object[])] },
        fetch,
        true,
      )
    ).status,
  ).toBe(400);
  expect(fetch.mock.calls.every((c) => c.length === 1)).toBe(true);
});
it('valida ciclo e integrantes y limita la respuesta de creación', async () => {
  const fetch = vi.fn(async (url: string) => (url === '/groups' ? { group: { slug: 'uno', secret: 1 } } : [row]));
  const body = { name: ' Uno ', members: [id], cycleYear: 2027, icon: 'Wallet' };
  expect((await mobileDirectory('create', { ...body, cycleYear: 2101 }, fetch, true)).status).toBe(400);
  expect((await mobileDirectory('create', { ...body, members: [id.replace('a', 'b')] }, fetch, true)).status).toBe(
    409,
  );
  expect((await mobileDirectory('create', body, fetch, true)).data).toEqual({ slug: 'uno' });
  expect(fetch).toHaveBeenLastCalledWith('/groups', {
    method: 'POST',
    body: JSON.stringify({ name: 'Uno', cycleYear: 2027, icon: 'Wallet', members: [id] }),
  });
});
it('protege las bajas bloqueadas y verifica el nombre del grupo antes de eliminar', async () => {
  const fetch = vi.fn(async (url: string) =>
    url === '/groups'
      ? [{ id, name: 'Grupo' }]
      : url.endsWith('deletion-requests')
        ? [{ id, status: 'pending', plan: { blockers: ['Ciclo abierto'], outcome: 'closed' } }]
        : [],
  );
  const [request] = (await mobileDirectory('requests', {}, fetch, true)).data as object[];
  expect((await mobileDirectory('resolve', { ...request, approve: true }, fetch, true)).status).toBe(400);
  const [group] = (await mobileDirectory('groups', {}, fetch, true)).data as object[];
  expect((await mobileDirectory('remove-group', { ...group, name: 'Otro' }, fetch, true)).status).toBe(409);
  expect(fetch.mock.calls.every((c) => c.length === 1)).toBe(true);
});
it('no informa éxito completo si hay aprobaciones parciales', async () => {
  const fetch = vi.fn(async (url: string) =>
    url.endsWith('users')
      ? [{ ...row, is_active: false }]
      : { results: [{ status: 'rejected', reason: 'private' }] },
  );
  const selected = (await mobileDirectory('accounts', {}, fetch, true)).data;
  expect((await mobileDirectory('bulk-approve', { selected }, fetch, true)).data).toEqual({ failed: 1 });
});
it('permite corregir un perfil sin teléfono y envía solo los campos editables', async () => {
  const fetch = vi.fn(async (url: string) =>
    url.endsWith('users') ? [{ ...row, telefono: null }] : { success: true },
  );
  const [account] = (await mobileDirectory('accounts', {}, fetch, true)).data as { version: string }[];
  const result = await mobileDirectory(
    'update',
    {
      id,
      version: account.version,
      profile: { ...row, telefono: '', first_name: 'Rosa', role: 'admin' },
    },
    fetch,
    true,
  );
  expect(result.status).toBe(200);
  expect(JSON.stringify(fetch.mock.calls.at(-1))).not.toContain('private');
});
it('comprueba el parentesco inverso y no reemplaza vínculos existentes', async () => {
  const relativeId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
  const body = { personId: id, relativeId, role: 'madre', inverseRole: 'hijo' };
  const family = { kinds: [{ kind: 'parent', a: ['madre', 'padre'], b: ['hijo', 'hija'] }], relationships: [] };
  const fetch = vi.fn().mockResolvedValue(family);
  expect((await mobileDirectory('link', { ...body, inverseRole: 'madre' }, fetch, true)).status).toBe(400);
  expect((await mobileDirectory('link', body, fetch, true)).status).toBe(200);
  expect(fetch).toHaveBeenLastCalledWith('/families/relationships', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  fetch.mockResolvedValue({ ...family, relationships: [{ userA: relativeId, userB: id }] });
  expect((await mobileDirectory('link', body, fetch, true)).status).toBe(409);
});
