import { it, expect, vi } from 'vitest';
import { mobileNotices, noticeWrites } from './mobileNotices';
const schedule = {
  enabled: true,
  dry_run: false,
  fine_notice_enabled: true,
  fine_notice_interval_days: 2,
  payment_days: [1, 15],
};
it('deniega cambios y destinatarios de bienvenida al delegado', async () => {
  const fetch = vi.fn();
  for (const a of [...noticeWrites, 'recipients'])
    expect((await mobileNotices('a', a, {}, fetch, false)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it('simula sin ejecutar envíos ni entregar teléfonos completos', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue([{ recipientName: 'A', phone: '123456789', message: 'Hola', contributors: ['B'] }]);
  expect((await mobileNotices('a', 'preview', { ignoreDedup: true }, fetch, true)).data).toEqual([
    { name: 'A', suffix: '6789', text: 'Hola', people: ['B'] },
  ]);
  expect(fetch).toHaveBeenCalledWith('/groups/a/notifications/automation/preview', {
    method: 'POST',
    body: '{"userIds":[]}',
  });
});
it('valida días y descarta horarios desactualizados', async () => {
  const fetch = vi.fn().mockResolvedValue(schedule);
  for (const payment_days of [[], [1, 1], [0], [32], [1, 2, 3, 4, 5]])
    expect((await mobileNotices('a', 'schedule', { ...schedule, payment_days }, fetch, true)).status).toBe(400);
  expect((await mobileNotices('a', 'schedule', { ...schedule, previous: {} }, fetch, true)).status).toBe(409);
  expect(fetch).toHaveBeenCalledTimes(1);
  await mobileNotices('a', 'schedule', { ...schedule, previous: schedule, dry_run: true, run: true }, fetch, true);
  expect(JSON.parse(fetch.mock.calls.at(-1)?.[1].body)).toEqual({ ...schedule, dry_run: true });
});
it('protege la versión del archivo y rechaza un archivo ajeno al formato PDF', async () => {
  const fetch = vi.fn().mockResolvedValue({ enabled: false, document: { uploadedAt: 'hoy' } });
  expect(
    (await mobileNotices('a', 'attach', { fileName: 'a.pdf', contentBase64: 'abcd' }, fetch, true)).status,
  ).toBe(400);
  expect(
    (await mobileNotices('a', 'remove', { previous: false, documentVersion: 'ayer' }, fetch, true)).status,
  ).toBe(409);
  expect(fetch).toHaveBeenCalledTimes(1);
  await mobileNotices('a', 'toggle', { previous: false, documentVersion: 'hoy', enabled: true }, fetch, true);
  expect(fetch).toHaveBeenLastCalledWith('/groups/a/welcome', { method: 'PUT', body: '{"enabled":true}' });
});
