type Data = Record<string, unknown>;
const ok = (data: unknown) => ({ data, status: 200 });
const fail = (message: string, status = 400) => ({ data: { message }, status });
const config = (x: Data) => ({
  enabled: x.enabled,
  dry_run: x.dry_run,
  payment_days: x.payment_days,
  fine_notice_enabled: x.fine_notice_enabled,
  fine_notice_interval_days: x.fine_notice_interval_days,
});
export const noticeReads = ['welcome', 'notifications', 'recipients', 'preview', 'document'];
export const noticeWrites = ['toggle', 'schedule', 'attach', 'remove'];
export async function mobileNotices(
  id: string,
  action: string,
  input: Data,
  fetch: (path: string, init?: RequestInit) => Promise<unknown>,
  admin: boolean,
) {
  const welcome = '/groups/' + id + '/welcome';
  const automation = '/groups/' + id + '/notifications/automation';
  const put = async (path: string, data: Data) => {
    await fetch(path, { method: 'PUT', body: JSON.stringify(data) });
    return ok({ success: true });
  };
  if (!admin && !['welcome', 'notifications', 'preview'].includes(action))
    return fail('Solo para la administración de SOMA.', 403);
  if (action === 'welcome') return ok(await fetch(welcome));
  if (action === 'notifications') return ok(config((await fetch(automation)) as Data));
  if (action === 'recipients' || action === 'preview') {
    const rows =
      action === 'recipients'
        ? ((await fetch(welcome + '/recipients')) as { messages: Data[] }).messages
        : ((await fetch(automation + '/preview', {
            method: 'POST',
            body: JSON.stringify({ userIds: [] }),
          })) as Data[]);
    return ok(
      rows.map((m) => ({
        name: m.recipientName,
        suffix: String(m.phone).replace(/\D/g, '').slice(-4),
        text: m.text ?? m.message,
        sent: m.sent,
        people: Array.isArray(m.people) ? m.people.map((p) => p.name) : m.contributors,
      })),
    );
  }
  if (action === 'schedule') {
    const days = input.payment_days;
    const interval = input.fine_notice_interval_days;
    if (
      !Array.isArray(days) ||
      days.length < 1 ||
      days.length > 4 ||
      new Set(days).size !== days.length ||
      days.some((d) => !Number.isInteger(d) || d < 1 || d > 31) ||
      typeof interval !== 'number' ||
      !Number.isInteger(interval) ||
      interval < 1 ||
      interval > 10 ||
      [input.enabled, input.dry_run, input.fine_notice_enabled].some((x) => typeof x !== 'boolean')
    )
      return fail('Revisa los días de aviso.');
    const current = config((await fetch(automation)) as Data);
    if (!input.previous || JSON.stringify(config(input.previous as Data)) !== JSON.stringify(current))
      return fail('El horario cambió. Vuelve a abrir Recordatorios.', 409);
    return put(automation, config(input));
  }
  if (['toggle', 'attach', 'remove'].includes(action)) {
    const { fileName, contentBase64 } = input;
    if (
      action === 'attach' &&
      (typeof fileName !== 'string' ||
        !fileName.trim() ||
        typeof contentBase64 !== 'string' ||
        !contentBase64.startsWith('JVBERi0') ||
        Buffer.byteLength(contentBase64, 'base64') > 5242880)
    )
      return fail('Elige un PDF de hasta 5 MB.');
    const current = (await fetch(welcome)) as { enabled: boolean; document?: { uploadedAt: string } };
    if (input.documentVersion !== (current.document?.uploadedAt ?? null) || input.previous !== current.enabled)
      return fail('La bienvenida cambió. Vuelve a abrirla.', 409);
    if (action === 'toggle')
      return typeof input.enabled === 'boolean'
        ? put(welcome, { enabled: input.enabled })
        : fail('Elige si deseas activar la bienvenida.');
    if (action === 'attach') return put(welcome + '/document', { fileName, contentBase64 });
    if (!current.document) return fail('No hay documento.');
    await fetch(welcome + '/document', { method: 'DELETE' });
    return ok({ success: true });
  }
  return fail('Opción desconocida.', 404);
}
