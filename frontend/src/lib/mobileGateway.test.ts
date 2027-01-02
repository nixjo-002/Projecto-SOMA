import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mobileGateway, personalWriteRoute } from './mobileGateway';
import { backendFetch } from './backendFetch';

vi.mock('./backendFetch', () => ({ backendFetch: vi.fn() }));
const fetchMock = vi.mocked(backendFetch);
const token = (sub = 'member-1', role = 'user') => `header.${Buffer.from(JSON.stringify({ sub, role, sid: 'session-1', exp: 2000000000 })).toString('base64url')}.signature`;
const request = (path: string, bearer = token()) => new Request(`https://bancasoma.online/api/mobile/${path}`, { headers: bearer ? { Authorization: `Bearer ${bearer}` } : {} });
const group = { id: 'group-1', slug: 'group', name: 'Grupo', cycle_year: 2026, member_count: 1, members: [{ id: 'member-1', first_name: 'Ana', last_name: 'Vera', status: 'suspended' }], modules_config: {} };
beforeEach(() => fetchMock.mockReset());
describe('mobile gateway authorization and finance', () => {
  it('never falls back to browser cookies for missing native credentials', async () => {
    expect((await mobileGateway(request('groups', ''), ['groups'])).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('preserves replacement errors and stops every subsequent query', async () => {
    fetchMock.mockResolvedValue(Response.json({ code: 'SESSION_REPLACED' }, { status: 401 }));
    const result = await mobileGateway(request('groups'), ['groups']);
    expect(result.status).toBe(401);
    expect(await result.json()).toEqual({ code: 'SESSION_REPLACED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('sanitizes group lists and forwards the explicit native token', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json([{ ...group, secret: 'private' }, { ...group, id: 'group-2', slug: 'admin', can_manage: true }]));
    expect(await (await mobileGateway(request('groups'), ['groups'])).json()).toEqual([
      { id: 'group-1', slug: 'group', name: 'Grupo', cycleYear: 2026, memberCount: 1, canManage: false },
      { id: 'group-2', slug: 'admin', name: 'Grupo', cycleYear: 2026, memberCount: 1, canManage: true },
    ]);
    expect(fetchMock.mock.calls[1][0]).toBe('/groups/user/member-1');
    expect(fetchMock.mock.calls[1][2]).toBe(token());
  });
  it('rejects attempts to choose another member', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group));
    const result = await mobileGateway(request('groups/group?member=other'), ['groups', 'group']);
    expect(result.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('returns existing financial calculations, suspension and the group cycle', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group)).mockResolvedValueOnce(Response.json([{ id: 'charge-1', type: 'fee', amount: '20', paid_amount: '20', fine_amount: '0', status: 'paid', period: '2026-01', due_date: '2026-01-15' }])).mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json({ systemTime: '2026-09-30T12:00:00Z' }));
    const body = await (await mobileGateway(request('groups/group'), ['groups', 'group'])).json();
    expect(body.kpis.ahorroTotal).toBe(20);
    expect(body.kpis.deudaPendiente).toBe(0);
    expect(body.member.status).toBe('suspended');
    expect(body.group.cycleYear).toBe(2026);
    expect(body.asOf).toBe('2026-09-30T12:00:00.000Z');
  });
  it('does not turn failed finance reads into zero balances', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group)).mockResolvedValueOnce(Response.json({ message: 'Unavailable' }, { status: 503 })).mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json({ systemTime: '2026-09-30T12:00:00Z' }));
    expect((await mobileGateway(request('groups/group'), ['groups', 'group'])).status).toBe(503);
  });
  it('cannot proxy arbitrary backend paths or mutations', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    expect((await mobileGateway(request('users'), ['users'])).status).toBe(404);
    expect((await mobileGateway(new Request('https://bancasoma.online/api/mobile/groups', { method: 'POST', headers: { Authorization: `Bearer ${token()}` } }), ['groups'])).status).toBe(405);
    expect(fetchMock.mock.calls.every(call => call[0] === '/auth/session')).toBe(true);
  });
  it('returns only a safe account profile after login, without cookie authentication', async () => {
    fetchMock.mockResolvedValue(Response.json({ token: token(), role: 'user', user: { id: 'member-1', first_name: 'Ana', second_name: 'Vera', cedula: 'private', password: 'private', recovery_token: 'private' } }));
    const result = await mobileGateway(new Request('https://bancasoma.online/api/mobile/auth/login', { method: 'POST', body: JSON.stringify({ identifier: '123', password: 'pass' }) }), ['auth', 'login']);
    const body = await result.json();
    expect(body.user).toEqual({ id: 'member-1', name: 'Vera - Ana', firstName: 'Ana', nickname: null, avatar: null });
    expect(body).not.toHaveProperty('recovery_token');
    expect(fetchMock.mock.calls[0][2]).toBe('');
  });

  it('con apodo, la app saluda con él y el nombre completo sigue siendo el real (docs/perfil.md)', async () => {
    fetchMock.mockResolvedValue(Response.json({ token: token(), role: 'user', user: { id: 'member-1', first_name: 'Ana', second_name: 'Vera', nickname: ' Anita ', avatar: 'buho' } }));
    const result = await mobileGateway(new Request('https://bancasoma.online/api/mobile/auth/login', { method: 'POST', body: JSON.stringify({ identifier: '123', password: 'pass' }) }), ['auth', 'login']);
    expect((await result.json()).user).toEqual({ id: 'member-1', name: 'Vera - Ana', firstName: 'Anita', nickname: 'Anita', avatar: 'buho' });
  });

  it('el perfil solo por las rutas de la lista y solo para socios', async () => {
    fetchMock.mockImplementation(async (route: string) => Response.json(route === '/auth/session' ? { active: true } : { id: 'member-1', greetingName: 'Ana' }));
    const get = await mobileGateway(new Request('https://bancasoma.online/api/mobile/profile', { headers: { authorization: `Bearer ${token()}` } }), ['profile']);
    expect(get.status).toBe(200);
    expect(fetchMock.mock.calls.map((call) => call[0])).toContain('/profile/me');
    const bad = await mobileGateway(new Request('https://bancasoma.online/api/mobile/profile/requests/x', { method: 'POST', headers: { authorization: `Bearer ${token()}` }, body: '{}' }), ['profile', 'requests', 'x']);
    expect(bad.status).toBe(404);
  });
  it('builds the native member view on the server, scoped to the caller', async () => {
    const routes: Record<string, unknown> = {
      '/auth/session': { active: true },
      '/groups/group/member-view': { ...group, failed_months_limit: 3, modules_config: { fees: { enabled: true, amount: 20, paymentDayOfMonth: 15, fineType: 'fixed', fineAmount: 1 } } },
      '/charges/user/member-1/group/group-1': [
        { id: 'c1', type: 'fee', amount: '20', paid_amount: '20', fine_amount: '0', status: 'paid', period: '2026-01', due_date: '2026-01-15', paid_at: '2026-01-10' },
        { id: 'c2', type: 'fee', amount: '20', paid_amount: '0', fine_amount: '0', status: 'pending', period: '2026-09', due_date: '2026-09-15' },
      ],
      '/loans/user/member-1/group/group-1': [],
      '/time': { systemTime: '2026-09-30T12:00:00Z' },
    };
    fetchMock.mockImplementation(async (route) => routes[route as string] === undefined ? Response.json({ message: 'no' }, { status: 404 }) : Response.json(routes[route as string]));
    const response = await mobileGateway(request('member/groups/group'), ['member', 'groups', 'group']);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.savings.saved).toBe(20);
    expect(body.due.overdueCount).toBe(1);
    expect(body.due.overdueTotal).toBe(21);
    expect(body.due.groups[0].lines[0]).not.toHaveProperty('charge');
    expect(body.months).toHaveLength(12);
    expect(body.rules.map((r: { key: string }) => r.key)).toEqual(['fees', 'failedMonths']);
    expect(body.roster).toEqual([{ id: 'member-1', name: 'Vera - Ana', status: 'suspended' }]);
    expect(body.closeout).toBeNull();
    const calls = fetchMock.mock.calls.map(call => call[0]);
    expect(calls).toContain('/charges/user/member-1/group/group-1');
    expect(calls.every(route => !String(route).includes('member-2'))).toBe(true);
  });
  it('keeps the native member view for members only', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    expect((await mobileGateway(request('member/groups/group', token('admin', 'admin')), ['member', 'groups', 'group'])).status).toBe(403);
  });
  it('changes the provisional password without a session and validates it first', async () => {
    const post = (body: unknown) => new Request('https://bancasoma.online/api/mobile/auth/change-password', { method: 'POST', body: JSON.stringify(body) });
    expect((await mobileGateway(post({ cedula: '123', currentPassword: 'x', newPassword: 'abcdefgh' }), ['auth', 'change-password'])).status).toBe(400);
    expect((await mobileGateway(post({ cedula: '1712345678', currentPassword: '1712345678', newPassword: 'corta' }), ['auth', 'change-password'])).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValue(Response.json({ success: true }));
    const ok = await mobileGateway(post({ cedula: '1712345678', currentPassword: '1712345678', newPassword: 'nueva-clave', extra: 'x' }), ['auth', 'change-password']);
    expect(ok.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe('/auth/change-password');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ cedula: '1712345678', currentPassword: '1712345678', newPassword: 'nueva-clave' });
    expect(fetchMock.mock.calls[0][2]).toBe('');
  });
});

describe('mobile gateway — Mis finanzas', () => {
  it('simula interés solo en la cuenta del socio y valida el horizonte', async () => {
    const path = 'personal/interest/projection';
    const get = (months: number) => mobileGateway(request(path + '?months=' + months + '&monthlyDeposit=12.50&userId=otro'), path.split('/'));
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ months: [] }));
    expect((await get(6)).status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe('/personal-management/me/interest/projection?months=6&monthlyDeposit=12.50');
    fetchMock.mockResolvedValueOnce(Response.json({}));
    expect((await get(7)).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  const id = '3f2a1c4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
  const write = (path: string, body: unknown, method = 'POST', bearer = token()) =>
    new Request(`https://bancasoma.online/api/mobile/${path}`, { method, body: JSON.stringify(body), headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' } });
  it('only maps the listed writes, always to the caller\'s own (me) personal routes', () => {
    expect(personalWriteRoute('POST', ['transactions'])).toBe('/personal-management/me/transactions');
    expect(personalWriteRoute("POST", ["transactions", id, "void"])).toBe(`/personal-management/me/transactions/${id}/void`);
    expect(personalWriteRoute('POST', ['goals', id, 'movements'])).toBe(`/personal-management/me/goals/${id}/movements`);
    expect(personalWriteRoute('POST', ['goals', id, 'debt'])).toBe(`/personal-management/me/goals/${id}/debt`);
    expect(personalWriteRoute('POST', ['goals', '..', 'debt'])).toBeNull();
    expect(personalWriteRoute('PUT', ['cash'])).toBe('/personal-management/me/cash');
    expect(personalWriteRoute('POST', ['fund', 'income'])).toBe('/personal-management/me/fund/income');
    expect(personalWriteRoute('POST', ['cash', 'transfers'])).toBe('/personal-management/me/cash/transfers');
    expect(personalWriteRoute('POST', ['cash'])).toBeNull();
    expect(personalWriteRoute('PUT', ['plans', id])).toBe(`/personal-management/me/plans/${id}`);
    expect(personalWriteRoute('POST', ['remove'])).toBeNull();
    expect(personalWriteRoute('POST', ['profile'])).toBeNull();
    expect(personalWriteRoute('PUT', ['interest'])).toBe('/personal-management/me/interest');
    expect(personalWriteRoute('POST', ['interest', 'accruals', id, 'reconcile'])).toBe('/personal-management/me/interest/accruals/' + id + '/reconcile');
    expect(personalWriteRoute('POST', ['interest', 'holidays'])).toBeNull();
    expect(personalWriteRoute('DELETE', ['interest', 'holidays', '2027-01-01'])).toBeNull();
    expect(personalWriteRoute('POST', ['groups'])).toBe('/personal-management/me/groups');
    expect(personalWriteRoute('POST', ['groups', id, 'unlink'])).toBe(`/personal-management/me/groups/${id}/unlink`);
    expect(personalWriteRoute('DELETE', ['groups', id])).toBeNull();
    expect(personalWriteRoute('POST', ['goals', '..', 'movements'])).toBeNull();
    expect(personalWriteRoute('POST', ['goals', 'other-user', 'movements'])).toBeNull();
    expect(personalWriteRoute('DELETE', ['transactions'])).toBeNull();
    expect(personalWriteRoute("POST", ["transactions", "other", "void"])).toBeNull();
  });
  it('forwards a member\'s movement with its body and the native token', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({ id: 'tx-1' }));
    const body = { kind: 'expense', description: 'Supermercado', amount: 12.5, occurredOn: '2026-12-16' };
    const result = await mobileGateway(write('personal/transactions', body), ['personal', 'transactions']);
    expect(result.status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe('/personal-management/me/transactions');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual(body);
    expect(fetchMock.mock.calls[1][2]).toBe(token());
  });
  it('refuses unlisted personal writes, the admin and non-object bodies', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    expect((await mobileGateway(write('personal/remove', {}), ['personal', 'remove'])).status).toBe(404);
    expect((await mobileGateway(write('personal/transactions', {}, 'POST', token('admin', 'admin')), ['personal', 'transactions'])).status).toBe(403);
    expect((await mobileGateway(write('personal/transactions', [1, 2]), ['personal', 'transactions'])).status).toBe(400);
    expect(fetchMock.mock.calls.every(call => call[0] === '/auth/session')).toBe(true);
  });
  it('passes backend validation errors through', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({ message: 'No tienes saldo libre suficiente.' }, { status: 400 }));
    const result = await mobileGateway(write(`personal/goals/${id}/movements`, { kind: 'deposit', amount: 99999 }), ['personal', 'goals', id, 'movements']);
    expect(result.status).toBe(400);
    expect((await result.json()).message).toBe('No tienes saldo libre suficiente.');
  });
});

describe('mobile gateway — vincular la app', () => {
  const post = (path: string, body: unknown, bearer = '') => new Request(`https://bancasoma.online/api/mobile/${path}`, {
    method: 'POST', body: JSON.stringify(body), headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
  });
  const LINK = '9b1c3f6e-2d4a-4c8b-9f0e-1a2b3c4d5e6f';
  it('pide el código sin sesión y solo pasa los campos conocidos', async () => {
    fetchMock.mockResolvedValue(Response.json({ challengeId: 'c', phoneHint: '21', expiresAt: 'x', resendAfter: 60 }));
    const result = await mobileGateway(post('auth/device-link/start', { identifier: '1712345678', password: 'p', deviceId: LINK, deviceName: 'Redmi', role: 'admin' }), ['auth', 'device-link', 'start']);
    expect(await result.json()).toEqual({ challengeId: 'c', phoneHint: '21', expiresAt: 'x', resendAfter: 60 });
    expect(fetchMock.mock.calls[0][0]).toBe('/auth/device-link/start');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ identifier: '1712345678', password: 'p', deviceId: LINK, deviceName: 'Redmi' });
    expect(fetchMock.mock.calls[0][2]).toBe('');
  });
  it('al verificar el código devuelve la sesión de la app y el vínculo, sin datos privados', async () => {
    fetchMock.mockResolvedValue(Response.json({ token: token(), role: 'user', user: { first_name: 'Ana', second_name: 'Vera', cedula: 'private' }, link: { id: LINK, secret: 's'.repeat(43), method: 'password' } }));
    const body = await (await mobileGateway(post('auth/device-link/verify', { challengeId: LINK, code: '123456', deviceId: LINK }), ['auth', 'device-link', 'verify'])).json();
    expect(body).toMatchObject({ role: 'user', sessionId: 'session-1', user: { id: 'member-1', name: 'Vera - Ana', firstName: 'Ana' }, link: { id: LINK, secret: 's'.repeat(43) } });
    expect(JSON.stringify(body)).not.toContain('private');
  });
  it('pasa los errores del backend (PIN incorrecto, vínculo revocado) con su código', async () => {
    fetchMock.mockResolvedValue(Response.json({ code: 'PIN_INVALID', message: 'PIN incorrecto. Te quedan 4 intentos.', attemptsLeft: 4 }, { status: 400 }));
    const result = await mobileGateway(post('auth/device-login', { linkId: LINK, secret: 's'.repeat(43), pin: '000001' }), ['auth', 'device-login']);
    expect(result.status).toBe(400);
    expect(await result.json()).toMatchObject({ code: 'PIN_INVALID', attemptsLeft: 4 });
  });
  it('elegir huella o PIN exige la sesión', async () => {
    expect((await mobileGateway(post('auth/device-link/unlock', { linkId: LINK, secret: 's'.repeat(43), method: 'pin', pin: '482915' }), ['auth', 'device-link', 'unlock'])).status).toBe(401);
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({ success: true, method: 'pin' }));
    const ok = await mobileGateway(post('auth/device-link/unlock', { linkId: LINK, secret: 's'.repeat(43), method: 'pin', pin: '482915', subject: 'otro' }, token()), ['auth', 'device-link', 'unlock']);
    expect(await ok.json()).toEqual({ success: true, method: 'pin' });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ linkId: LINK, secret: 's'.repeat(43), method: 'pin', pin: '482915' });
    expect(fetchMock.mock.calls[1][2]).toBe(token());
  });
  it('recuperar contraseña: sin sesión y solo cédula, código y contraseña nueva', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, message: 'Código enviado', phoneHint: '21' }));
    const sent = await mobileGateway(post('auth/recover-request', { cedula: '1712345678', telefono: '0999' }), ['auth', 'recover-request']);
    expect(await sent.json()).toEqual({ success: true, message: 'Código enviado', phoneHint: '21' });
    expect(fetchMock.mock.calls[0][0]).toBe('/auth/recover-request');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ cedula: '1712345678' });
    expect(fetchMock.mock.calls[0][2]).toBe('');
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(Response.json({ success: true }));
    await mobileGateway(post('auth/recover-verify', { cedula: '1712345678', otp: '123456', newPassword: 'clave-nueva-9', extra: 1 }), ['auth', 'recover-verify']);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ cedula: '1712345678', otp: '123456', newPassword: 'clave-nueva-9' });
  });
});

describe('operaciones de socio móvil', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  function send(route: string, body: object, role = 'user') {
    const req = new Request(request(route, token('user', role)), { method: 'POST', body: JSON.stringify(body) });
    return mobileGateway(req, route.split('/'));
  }
  it('consulta el envío del aviso sin reenviar otra identidad ni aceptar filtros ambiguos', async () => {
    const receipt = '10000000-0000-4000-8000-000000000002';
    const path = 'member/receipts/' + id;
    const get = (query: string) => mobileGateway(request(path + '?' + query), path.split('/'));
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json([]));
    expect((await get('receipt=' + receipt + '&userId=otro')).status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe('/member-receipts/' + id + '?receipt=' + receipt);
    fetchMock.mockImplementation(async () => Response.json({}));
    expect((await get('receipt=otro')).status).toBe(400);
    expect((await get('receipt=' + receipt + '&receipt=' + id)).status).toBe(400);
  });
  it('descarta campos de identidad del comprobante', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ duplicate: false }));
    const result = await send('member/receipts/' + id, { imageBase64: 'YWJj', phone: 'otro', userId: 'otro' });
    expect(result.status).toBe(200);
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ imageBase64: 'YWJj' }));
  });
  it('bloquea las operaciones de socio para el rol admin', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({}));
    expect((await send('member/requests/' + id, {}, 'admin')).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('envía monto y plazo numéricos, conserva el motivo y toma el grupo de la ruta', async () => {
    const reason = 'a'.repeat(500);
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ status: 'pending' }));
    const response = await send('member/requests/' + id, {
      amount: 100.25, termMonths: 3, reason, groupId: 'otro', userId: 'otro', interestRate: 0,
    });
    expect(response.status).toBe(200);
    const [path, options] = fetchMock.mock.calls[1];
    expect(path).toBe('/loan-requests');
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual({ groupId: id, amount: 100.25, termMonths: 3, reason });
  });
  it('rechaza campos inválidos sin enviar solicitudes incompletas', async () => {
    for (const patch of [{ amount: '100' }, { termMonths: null }, { reason: 'x'.repeat(501) }, { reason: {} }]) {
      fetchMock.mockResolvedValueOnce(Response.json({}));
      const response = await send('member/requests/' + id, { amount: 100, termMonths: 2, ...patch });
      expect(response.status).toBe(400);
    }
    expect(fetchMock.mock.calls.every(([, options]) => !options?.method)).toBe(true);
  });
  it('envía una propuesta vigente sin copiar sus campos al préstamo', async () => {
    const option = { amount: 100, termMonths: 2, monthly: 55, interest: 10 };
    const offer = { expiresAt: '2027-02-10' };
    const eligibility = { canRequest: true, firstPeriod: '2027-01', minAmount: 1, maxAmount: 400, maxTerm: 2, interestRate: 5 };
    for (const value of [{}, { available: true, member: { offer, options: [option] } }, { eligibility }, { status: 'pending' }])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    const response = await send('member/requests/' + id, {
      amount: 100, termMonths: 2, reason: ' ', proposal: { ...offer, interest: 10, monthly: 55 },
    });
    expect(response.status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({ groupId: id, amount: 100, termMonths: 2 });
  });
  it('revalida propuesta al simular y bloquea la confirmación tras vencer', async () => {
    const option = { amount: 100, termMonths: 2, monthly: 55, interest: 10 };
    const offer = { expiresAt: '2027-02-10' };
    const body = { amount: 100, termMonths: 2, proposal: { ...offer, interest: 10, monthly: 55 } };
    const current = { available: true, member: { offer, options: [option] } };
    const eligibility = { canRequest: true, firstPeriod: '2027-01', paymentDay: 31, minAmount: 1, maxAmount: 400, maxTerm: 2, interestRate: 5 };
    for (const value of [{}, current, { eligibility }, {}, { available:true, member:{ offer:null, options:[] } }])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    const preview = await send('member/requests/' + id + '/preview', body);
    expect(await preview.json()).toMatchObject({ total:110, totalInterest:10 });
    expect((await send('member/requests/' + id, body)).status).toBe(409);
    expect(fetchMock.mock.calls.every(([, options]) => !options?.method)).toBe(true);
  });
  it('muestra el cambio de tasa aunque se aprueben el mismo monto y plazo', async () => {
    const path = 'member/requests/' + id;
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({
      eligibility: {}, requests: [{ id, amount: 100, term_months: 2, interest_rate: 5, status: 'approved',
        loan_id: 'loan', approved_amount: 100, approved_term_months: 2, approved_rate: 4 }],
    }));
    const response = await mobileGateway(request(path), path.split('/'));
    expect((await response.json()).requests[0]).toMatchObject({
      label: 'Aprobada con cambios', rate: 5, approved: { amount: 100, term: 2, rate: 4 },
    });
  });
  it('simula sin crear y respeta el plazo máximo del servidor', async () => {
    const eligibility = { canRequest: true, firstPeriod: '2027-01', paymentDay: 31, minAmount: 1, maxAmount: 400, maxTerm: 2, interestRate: 5 };
    for (const termMonths of [2, 3]) {
      fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ eligibility }));
      const response = await send('member/requests/' + id + '/preview', { amount: 100, termMonths });
      expect(response.status).toBe(termMonths === 2 ? 200 : 400);
      if (termMonths === 2) expect(await response.json()).toMatchObject({
        rate: 5, rows: [{ dueDay: '2027-01-31', total: 55 }, { dueDay: '2027-02-28', total: 55 }],
      });
    }
    expect(fetchMock.mock.calls.every(([, options]) => !options?.method)).toBe(true);
  });
});

it('mantiene el límite general fuera de la carga de imágenes del socio', async () => {
  const { bodyLimitFor } = await import('./requestBody');
  const id = '10000000-0000-4000-8000-000000000001';
  expect(bodyLimitFor('/api/mobile/member/receipts/' + id)).toBe(8 * 1024 * 1024);
  expect(bodyLimitFor('/api/mobile/member/requests/' + id)).toBe(1024 * 1024);
});

describe('resultados de grupo', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  it('omite datos internos y opciones sin oferta', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({
      available: true, member: { rank: 3, noCash: true, attributed: 22, options: [{ amount: 100 }] },
    }));
    const path = 'member/projection/' + id;
    expect(await (await mobileGateway(request(path), path.split('/'))).json()).toEqual({ available: true, attributed: 22, options: [] });
  });
  it('rechaza una identidad adicional', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }));
    const path = 'member/participation/' + id + '/other';
    expect((await mobileGateway(request(path), path.split('/'))).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('respeta la denegación de acceso a los financiadores', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({}, { status: 403 }));
    const path = 'manage/fundings/loans/' + id;
    expect((await mobileGateway(request(path), path.split('/'))).status).toBe(403);
  });
});

it('muestra el total de la oferta sin multiplicar cuotas redondeadas ni exponer campos internos', async () => {
  const path = 'member/projection/11111111-1111-4111-8111-111111111111';
  const option = { amount: 100, termMonths: 3, interest: 10, monthly: 36.67 };
  fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({
    available: true, member: { offer: { expiresAt: '2027-02-10' }, options: [{ ...option, rank: 1 }] },
  }));
  const response = await mobileGateway(request(path), path.split('/'));
  expect((await response.json()).options).toEqual([{ ...option, total: 110 }]);
});

describe('panel compacto de socios', () => {
  it.each([1, 10])('conserva importes y limita consultas con %i grupos abiertos', async count => {
    const groups = Array.from({length:count}, (_, i) => ({ ...group, id: 'g'+i, slug: 'g'+i }));
    const charges = groups.flatMap((g,i) => Array.from({length:12}, (_,m) => ({
      id: g.id+'-'+m, group_id:g.id, type:'fee', status:'pending', amount:String(20+i), paid_amount:'0', fine_amount:'0',
      period:'2026-'+String(m+1).padStart(2,'0'), due_date:'2026-'+String(m+1).padStart(2,'0')+'-15',
    })));
    const time = {systemTime:'2026-01-02T12:00:00Z'};
    for(const value of [{active:true}, groups, charges, [], time]) fetchMock.mockResolvedValueOnce(Response.json(value));
    const body = await (await mobileGateway(request('member/panel'), ['member','panel'])).json();
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(body).toHaveLength(count);
    let oldBytes=0;
    for (const [i,g] of groups.entries()){
      for(const value of [{active:true}, g, charges.filter(c=>c.group_id===g.id), [], time, null])
        fetchMock.mockResolvedValueOnce(Response.json(value));
      const path='member/groups/'+g.slug;
      const full=await (await mobileGateway(request(path),path.split('/'))).json();
      oldBytes+=Buffer.byteLength(JSON.stringify(full));
      expect(body[i].card.savings).toEqual(full.savings);
      expect(body[i].card.due.next.total).toBe(20+i);
      expect(body[i].card.due.next).toEqual(full.due.next);
      expect(body[i].card.due.overdueSince).toEqual(full.due.overdueSince);
      expect(body[i].card).not.toHaveProperty('months');
      expect(body[i].card).not.toHaveProperty('roster');
    }
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThan(oldBytes);
  });
});

it('el panel solo consulta el cierre de los grupos congelados y excluye datos de detalle', async () => {
  const member = { entitlement: 300, paid: 220, remaining: 80, breakdown: {} };
  const clubs = [{...group, frozen: false}, {...group, id:'g2', frozen:true}];
  for(const value of [{active:true}, clubs, [], [], {systemTime:'2027-01-01T12:00:00Z'},
    {status:'frozen',year:2026,member,interestLines:['privado']}]) {
    fetchMock.mockResolvedValueOnce(Response.json(value));
  }
  const response = await mobileGateway(request('member/panel'), ['member','panel']);
  const body = await response.json();
  expect(fetchMock.mock.calls[5][0]).toBe('/charges/closeout/mine/group/g2');
  expect(body[0].card.closeout).toBeNull();
  expect(body[1].card.closeout).toEqual({entitlement:300,paid:220,remaining:80});
});

it('rechaza el panel del socio con rol de administración general', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({active:true}));
  expect((await mobileGateway(request('member/panel', token('a','admin')), ['member','panel'])).status).toBe(403);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('el efecto sobre el cierre no crea una solicitud ni expone el resto del cálculo', async () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const path = 'member/requests/' + id + '/impact';
  const eligibility = { canRequest:true, minAmount:10, maxAmount:200, firstPeriod:'2027-01', maxTerm:2, interestRate:5 };
  for (const body of [{}, {eligibility}, {total:200,impact:{cost:10,difference:-4,after:39}}])
    fetchMock.mockResolvedValueOnce(Response.json(body));
  const response = await mobileGateway(new Request(request(path), {method:'POST',body:JSON.stringify({amount:100,termMonths:2,userId:'other'})}),path.split('/'));
  expect(await response.json()).toEqual({cost:10,difference:-4});
  expect(fetchMock.mock.calls[2][0]).toBe('/loan-suggestions/mine/closing/'+id+'/preview');
  expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({amount:100,termMonths:2});
});

it('consulta el historial con la identidad de sesión, sin reenviar un titular elegido por el cliente', async () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const path = 'member/history/' + id;
  fetchMock.mockResolvedValueOnce(Response.json({ active:true })).mockResolvedValueOnce(Response.json({ events:[], incomplete:0 }));
  expect((await mobileGateway(request(path + '?user=other'),path.split('/'))).status).toBe(200);
  expect(fetchMock.mock.calls[1][0]).toBe('/capital/mine/' + id + '/history');
  expect(fetchMock.mock.calls[1][2]).toBe(token());
});

it('incluye actividad acotada sin textos internos ni peticiones por grupo', async () => {
  const entry = { id: 'r', kind: 'loan_approved', amount: 500, months: 4, firstDue: '2027-07-10', at: '2027-06-10T10:00:00Z' };
  const activity = Array.from({length: 9}, (_, i) => ({ ...entry, ...(i === 1 ? { kind: 'payment_registered', periods: ['2027-01', 'privado'] } : {}), resolution_note: 'privado' }));
  for (const value of [{active:true}, [{...group,activity}], [], [], {systemTime:'2027-06-10T12:00:00Z'}])
    fetchMock.mockResolvedValueOnce(Response.json(value));
  const response = await mobileGateway(request('member/panel'), ['member','panel']);
  const [item] = await response.json();
  expect(item.activity).toHaveLength(6);
  expect(item.activity[0]).toEqual(entry);
  expect(item.activity[1].periods).toEqual(['2027-01']);
  expect(fetchMock).toHaveBeenCalledTimes(5);
});

describe('pendientes de administración móvil', () => {
  const path = 'manage/groups/group/pending';
  const load = () => mobileGateway(request(path), path.split('/'));
  it('mantiene el monto sin confirmar y solo devuelve las solicitudes pendientes del grupo', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group))
      .mockResolvedValueOnce(Response.json([{ userId: 'member-1', intakeId: 'r', parsedAmount: null, phone: 'private' }]))
      .mockResolvedValueOnce(Response.json([{ id: 'l', status: 'pending', amount: 300, term_months: 3, first_name: 'Ana', last_name: 'Vera', reason: 'private' }, { status: 'approved' }]));
    expect(await (await load()).json()).toEqual({
      receipts: [{ id: 'r', member: 'member-1', name: 'Vera - Ana', amount: null }],
      loans: [{ id: 'l', name: 'Vera - Ana', amount: 300, months: 3 }],
    });
    expect(fetchMock.mock.calls.slice(-2).map(call => call[0])).toEqual(['/receipt-review/pending-for-group/group-1', '/loan-requests/group/group-1']);
  });
  it('no muestra una bandeja vacía si falta permiso para revisar préstamos', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group))
      .mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json({}, { status: 403 }));
    expect((await load()).status).toBe(403);
  });
});

describe('revisión nativa de pendientes', () => {
  const id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const loan = { id, status: 'pending', member_status: 'active', amount: 300, term_months: 3, reason: 'Materiales' };
  const receipt = { intakeId: id, userId: 'ana', parsedAmount: 40 };
  const review = (action: string, body?: object) => {
    const path = 'manage/groups/group/review/' + id + '/' + action;
    const req = body ? new Request(request(path), { method: 'POST', headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' }, body: JSON.stringify(body) }) : request(path);
    return mobileGateway(req, path.split('/'));
  };
  const mock = (...items: unknown[]) => items.forEach(item => fetchMock.mockResolvedValueOnce(Response.json(item)));
  beforeEach(() => mock({ active: true }, { ...group, modules_config: { loans: { interestRate: 5 } } }));
  it('simula con el reloj del grupo y muestra el costo', async () => {
    mock([loan], { availableLiquidity: 420 }, { systemTime: '2025-12-23T12:00:00Z' });
    expect(await (await review('loan')).json()).toMatchObject({ eligible: true, interest: 45, total: 345, rows: [
      { period: '2026-01', total: 115 }, { period: '2026-02', total: 115 }, { period: '2026-03', total: 115 },
    ] });
  });
  it.each([[420, '2026-11-10'], [299, '2025-12-23'], [500, '2025-12-23']])('no aprueba fuera de ciclo o con liquidez insuficiente o modificada', async (availableLiquidity, date) => {
    mock([loan], { availableLiquidity }, { systemTime: date + 'T12:00:00Z' });
    expect((await review('approve', { amount: 300, months: 3, rate: 5, first: '2026-01', available: 420 })).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it('aprueba únicamente las condiciones revisadas', async () => {
    mock([loan], { availableLiquidity: 420 }, { systemTime: '2025-12-23T12:00:00Z' }, { status: 'approved' });
    expect(await (await review('approve', { amount: 300, months: 3, rate: 5, first: '2026-01', available: 420, termMonths: 7 })).json()).toEqual({ done: true });
    expect(fetchMock.mock.calls.at(-1)?.[1]?.body).toBe('{}');
  });
  const proposal = { amount: 300, months: 3, proposedAmount: 250, proposedMonths: 3 };
  const confirmed = { ...proposal, first: '2026-01', rate: 5, available: 420, total: 287.5, note: '  Monto ajustado  ' };
  const cash = { availableLiquidity: 420 };
  const clock = { systemTime: '2026-01-01T04:30:00Z' };
  it('simula en hora de Ecuador y concilia los centavos sin escribir', async () => {
    mock([loan], cash, clock);
    expect(await (await review('simulate', proposal)).json()).toMatchObject({
      eligible: true, maxTerm: 12, interest: 37.5, total: 287.5,
      rows: [{ period: '2026-01', total: 95.83 }, { period: '2026-02', total: 95.83 }, { period: '2026-03', total: 95.84 }],
    });
    expect(fetchMock.mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true);
  });
  it('aprueba con los valores propuestos y la nota limpia', async () => {
    mock([loan], cash, clock, { status: 'approved' });
    expect(await (await review('approve', confirmed)).json()).toEqual({ done: true });
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toEqual({ amount: 250, termMonths: 3, note: 'Monto ajustado' });
  });
  it.each([{ total: 275 }, { available: 419 }, { rate: 7 }, { first: '2026-02' }, { note: 'x'.repeat(501) }])('bloquea la aprobación modificada si cambia el resumen o la nota no es válida', async patch => {
    mock([loan], cash, clock);
    expect((await review('approve', { ...confirmed, ...patch })).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it.each([{ proposedAmount: 0 }, { proposedAmount: 20.001 }, { proposedMonths: 1.5 }, { proposedMonths: 13 }])('rechaza condiciones inválidas', async patch => {
    mock([loan], cash, clock);
    expect((await review('simulate', { ...proposal, ...patch })).status).toBe(400);
  });
  it('limita el plazo al cierre del ciclo y detecta falta de efectivo', async () => {
    mock([loan], { availableLiquidity: 200 }, { systemTime: '2026-11-02T12:00:00Z' });
    expect(await (await review('simulate', proposal)).json()).toMatchObject({ eligible: false, maxTerm: 1 });
  });
  it('no permite leer imágenes fuera de la bandeja', async () => {
    mock([]);
    expect((await review('image')).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('no asigna un comprobante que cambió de socio', async () => {
    mock([receipt]);
    expect((await review('apply', { member: 'otro', amount: 40 })).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('conserva como pendiente un reparto ambiguo', async () => {
    mock([receipt], { applied: false, reason: 'internal' });
    expect(await (await review('apply', { member: 'ana', amount: 40 })).json()).toEqual({ done: false });
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/receipt-review/' + id + '/reprocess');
  });
  it('retira un falso positivo sin invocar el rechazo ni el registro de pagos', async () => {
    mock([receipt], { success: true });
    expect(await (await review('mistake', { member: 'ana', amount: 40 })).json()).toEqual({ done: true });
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/receipt-review/' + id + '/mistake');
  });
  it('no retira una detección cuyo importe cambió', async () => {
    mock([receipt]);
    expect((await review('mistake', { member: 'ana', amount: 20 })).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it.each(['reject', 'dismiss'])('requiere motivo para %s', async action => {
    expect((await review(action, { reason: '  ' })).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

it('registra el pago individual con el reloj y la identidad validados por el servidor', async () => {
  const member = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const path = 'manage/groups/group/payment/' + member;
  const now = '2026-01-10T12:00:00.000Z';
  for (const data of [{ active: true }, { ...group, members: [{ ...group.members[0], id: member }] },
    [{ id: 'fee', user_id: member, type: 'fee', amount: 20, status: 'pending', due_date: '2026-02-01T12:00:00Z', period: '2026-02' }],
    [], { systemTime: now }, [], { success: true, voucherId: 'voucher' }]) fetchMock.mockResolvedValueOnce(Response.json(data));
  const req = new Request(request(path), { method: 'POST', headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' },
    body: JSON.stringify({ attemptId: member, total: 1250, items: [{ id: 'fee', cents: 1250, base: 2000, fine: 0 }], groupId: 'otro', paidAt: 'ayer' }) });
  const result = await mobileGateway(req, path.split('/'));
  expect(await result.json()).toEqual({ voucherId: 'voucher' });
  const [route, init] = fetchMock.mock.calls.at(-1)!;
  expect(route).toBe('/charges/batch-pay');
  expect(JSON.parse(String(init?.body))).toMatchObject({ attemptId: member, groupId: group.id, expectedMemberId: member, paidAt: now,
    charges: [{ id: 'fee', amount: 12.5, fine: 0, expectedBaseCents: 2000, expectedFineCents: 0 }] });
});

it('revalida Caja si solo varían los segundos y entrega datos al cambiar de día o de socio', async () => {
  const path = 'manage/groups/group/cash';
  const read = async (systemTime: string, tag?: string, name = 'Ana') => {
    const req = request(path, token('actor', 'admin'));
    req.headers.set('X-Soma-Revalidate', '1');
    if (tag) req.headers.set('If-None-Match', tag);
    const members = [{...group.members[0], status:'active', first_name:name}];
    for (const row of [{active:true}, {...group,members}, [], [], {systemTime}]) fetchMock.mockResolvedValueOnce(Response.json(row));
    return mobileGateway(req, path.split('/'));
  };
  const first = await read('2026-12-30T04:59:01Z');
  expect((await first.json()).asOf).toBe('2026-12-30T04:59:01.000Z');
  const tag = first.headers.get('etag')!;
  expect((await read('2026-12-30T04:59:59Z', tag)).status).toBe(304);
  expect((await read('2026-12-30T04:59:59Z', tag, 'Eva')).status).toBe(200);
  expect((await read('2026-12-30T05:00:00Z', tag)).status).toBe(200);
});

it('revalida el panel completo después de autorizar y detecta cambios de otro administrador', async () => {
  const read = async (remaining: number, tag?: string) => {
    const req = request('member/panel');
    req.headers.set('X-Soma-Revalidate', '1');
    if (tag) req.headers.set('If-None-Match', tag);
    const member = { entitlement: 300, paid: 300 - remaining, remaining, breakdown: {} };
    for (const value of [{ active: true }, [{ ...group, frozen: true }], [], [],
      { systemTime: '2027-01-01T12:00:00Z' }, { status: 'frozen', year: 2026, member, interestLines: [] }]) {
      fetchMock.mockResolvedValueOnce(Response.json(value));
    }
    return mobileGateway(req, ['member', 'panel']);
  };
  const first = await read(80);
  const tag = first.headers.get('etag')!;
  expect(tag).toBeTruthy();
  const same = await read(80, tag);
  expect(same.status).toBe(304);
  expect(await same.text()).toBe('');
  expect(same.headers.get('cache-control')).toContain('no-store');
  const changed = await read(40, tag);
  expect(changed.status).toBe(200);
  expect(changed.headers.get('etag')).not.toBe(tag);
  expect((await changed.json())[0].card.closeout.remaining).toBe(40);
  const req = request('member/panel');
  req.headers.set('X-Soma-Revalidate', '1');
  req.headers.set('If-None-Match', tag);
  fetchMock.mockResolvedValueOnce(Response.json({ code: 'SESSION_REPLACED' }, { status: 401 }));
  expect((await mobileGateway(req, ['member', 'panel'])).status).toBe(401);
});

describe('historial de caja por socio', () => {
  const user = '10000000-0000-4000-8000-000000000001';
  const voucher = '20000000-0000-4000-8000-000000000001';
  const path = 'manage/groups/group/members/' + user + '/history';
  const read = (route = path) => mobileGateway(request(route), route.split('/'));
  const allocation = { voucher_id: voucher, voucher_amount: 100, paid_at: '2027-01-03', charge_id: 'c',
    fine_amount: '0.10', amount: '20.10', manual_photo: true, origin_name: 'privado' };
  const report = {
    charges: [{ id: 'c', type: 'fee', part: 1, period: '2027-01' }],
    payments: [{ ...allocation, id: 'a' }, { ...allocation, id: 'b', amount: '0.20', fine_amount: 0 }],
    transfers: [{ id: 't', charge_id: 'c', applied_at: '2027-01-04', amount: 2, fine_amount: 0 }],
  };
  function authorize() {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }))
      .mockResolvedValueOnce(Response.json({ ...group, members: [{ id: user }] }));
  }
  it('separa transferencias, suma únicamente las asignaciones del socio e incluye la multa una vez', async () => {
    authorize();
    fetchMock.mockResolvedValueOnce(Response.json(report)).mockResolvedValueOnce(Response.json([
      { id: 'd', performed_at: '2027-01-02', action_type: 'waive_interest', snapshot: { detail: 'privado' } },
    ]));
    const data = await (await read()).json();
    expect(data.payments).toHaveLength(1);
    expect(data.payments[0]).toMatchObject({ total: 20.30, photo: true, day: '2027-01-03' });
    expect(data.payments[0].lines[0]).toMatchObject({ label: 'Cuota de diciembre adelantada', fine: 0.1 });
    expect(data.transfers[0].amount).toBe(2);
    expect(data.actions[0].label).toBe('Condonación de intereses');
    expect(JSON.stringify(data)).not.toContain('privado');
  });
  it('conserva el abono individual y suma el reparto por persona solo si cuadra al centavo', async () => {
    for (const amount of ['50.70', '50.69']) {
      fetchMock.mockResolvedValueOnce(Response.json({ active: true }))
        .mockResolvedValueOnce(Response.json({ ...group, members: [{ id: user }, { id: 'other', last_name: 'Vera', first_name: 'Ana' }] }))
        .mockResolvedValueOnce(Response.json({ ...report, shared: ['29', amount].map((value, i) => ({
          voucher_id: voucher, user_id: 'other', type: 'fee', period: '2027-02', amount: value,
          fine_amount: i, id: String(i), origin_name: 'privado',
        })) })).mockResolvedValueOnce(Response.json([]));
      const data = await (await read()).json();
      const payment = data.payments[0];
      expect(payment.total).toBe(20.3);
      expect(payment.shared).toEqual(amount === '50.70'
        ? { total: 100, people: [{ name: 'Vera - Ana', total: 79.7, lines: [expect.anything(), expect.objectContaining({ fine: 1 })] }] }
        : { unavailable: true });
      expect(JSON.stringify(data)).not.toContain('privado');
    }
  });
  it('agrupa anulaciones por comprobante sin sumarlas a los abonos ni exponer identificadores de cuenta', async () => {
    authorize();
    const entry = { voucher_id: voucher, local_time: '2026-12-31 23:55', actor_name: 'Administración SOMA',
      reason: 'Duplicado', deleted_by: 'privado', member_name: 'Vera - Ana', amount: '20.10', own: true };
    fetchMock.mockResolvedValueOnce(Response.json({ ...report, reversals: [
      entry, { ...entry, own: false, amount: '0.20', member_name: 'Ríos - Daniel' },
      { ...entry, voucher_id: 'legacy', actor_name: null, amount: null, local_time: null },
    ] })).mockResolvedValueOnce(Response.json([]));
    const data = await (await read()).json();
    expect(data.payments).toHaveLength(1);
    expect(data.reversals).toMatchObject([
      { total: 20.3, day: '2026-12-31', time: '23:55', actor: 'Administración SOMA', reason: 'Duplicado',
        people: [{ name: 'Vera - Ana', amount: 20.1, own: true }, { name: 'Ríos - Daniel', amount: 0.2, own: false }] },
      { total: null, actor: 'Cuenta sin identificar' },
    ]);
    expect(JSON.stringify(data)).not.toContain('privado');
  });
  it('no consulta el informe de una persona ajena al grupo', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group));
    expect((await read()).status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('comprueba la asignación antes de abrir la imagen y prohíbe almacenarla en caché', async () => {
    authorize();
    fetchMock.mockResolvedValueOnce(Response.json(report));
    expect((await read(path + '/' + user)).status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    authorize();
    fetchMock.mockResolvedValueOnce(Response.json(report)).mockResolvedValueOnce(new Response('image', { headers: { 'Content-Type': 'image/jpeg' } }));
    const image = await read(path + '/' + voucher);
    expect(image.headers.get('cache-control')).toContain('no-store');
    expect(await image.text()).toBe('image');
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/charges/group/group-1/member/' + user + '/photo/' + voucher);
  });
});

describe('pagos con ahorro desde Caja', () => {
  const member = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const source = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
  const id = 'cccccccc-1111-4111-8111-cccccccccccc';
  const revision = 'a'.repeat(64);
  const base = 'manage/groups/group/payment/' + member;
  const authorize = () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }))
      .mockResolvedValueOnce(Response.json({ ...group, members: [member, source].map(id => ({ ...group.members[0], id })) }));
  };
  function send(step: string, body: object) {
    const path = base + '/savings/' + step;
    return mobileGateway(new Request(request(path), {
      method: 'POST', headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' }, body: JSON.stringify(body),
    }), path.split('/'));
  }
  it.each([true, false])('solo ofrece ahorro si el servidor lo habilita (%s)', async allowed => {
    authorize();
    const charge = { id, type: 'fee', status: 'pending', period: '2026-12', amount: 20, due_date: '2026-12-12', user_id: member };
    for (const item of [[charge, { ...charge, id: 'otro', user_id: source }, { ...charge, id: 'extra', type: 'extra_activity' }],
      [], { systemTime: '2026-12-01T12:00:00Z' }, [], { allowed }]) fetchMock.mockResolvedValueOnce(Response.json(item));
    const result = await (await mobileGateway(request(base), base.split('/'))).json();
    if (allowed) expect(result.savings.ids).toEqual([id]);
    else expect(result.savings).toBeUndefined();
    expect(result.lines).toHaveLength(2);
  });
  it('la vista previa nunca confirma y devuelve el faltante con centavos exactos', async () => {
    authorize();
    fetchMock.mockResolvedValueOnce(Response.json({ preview: true, revision, paid: [{ id, covered: 20.10 }], debt: 35.30, available: 20.10, applied: 20.10 }));
    const res = await send('preview', { source, ids: [id], preview: false, amount: 90 });
    expect(await res.json()).toMatchObject({ remaining: 15.20, after: 0, revision });
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toEqual({ sourceUserId: source, chargeIds: [id], preview: true });
  });
  it('rechaza confirmaciones sin revisión, cargos duplicados o personas de otro grupo', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }));
    expect((await send('confirm', { source, ids: [id] })).status).toBe(400);
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }));
    expect((await send('preview', { source, ids: [id, id] })).status).toBe(400);
    authorize();
    expect((await send('confirm', { source: id, ids: [id], revision })).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it('confirma únicamente la distribución revisada y traslada un conflicto sin reintentar', async () => {
    authorize();
    fetchMock.mockResolvedValueOnce(Response.json({ message: 'Saldo cambiado' }, { status: 409 }));
    expect((await send('confirm', { source, ids: [id], revision })).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toEqual({
      sourceUserId: source, chargeIds: [id], preview: false, expectedRevision: revision,
    });
  });
});

describe('anulación en Caja', () => {
  const user = '10000000-0000-4000-8000-000000000001';
  const voucher = '20000000-0000-4000-8000-000000000001';
  const revision = 'a'.repeat(64);
  const call = (action: string, body: object) => {
    const path = 'manage/groups/group/members/' + user + '/history/' + voucher + '/' + action;
    return mobileGateway(new Request(request(path), { method: 'POST', body: JSON.stringify(body) }), path.split('/'));
  };
  const auth = () => fetchMock.mockResolvedValueOnce(Response.json({ active: true }))
    .mockResolvedValueOnce(Response.json({ ...group, members: [{ ...group.members[0], id: user }] }));
  it('separa la vista previa del envío y no reenvía identidades ni montos del cliente', async () => {
    auth().mockResolvedValueOnce(Response.json({ total: 20, revision, lines: [
      { id: 'x', userId: user, amount: 20, type: 'fee', part: 0, period: '2026-01', fine: 1, before: 0, after: 19 },
    ] }));
    const result = await (await call('preview', { reason: 'borrar' })).json();
    expect(result.people[0]).toMatchObject({ name: 'Vera - Ana', amount: 20, lines: [{ type: 'fee', fine: 1, after: 19 }] });
    expect(fetchMock.mock.calls[2][0]).toContain('/reversal/' + voucher + '/preview');
    expect(fetchMock.mock.calls[2][1]?.body).toBe('{}');
    auth().mockResolvedValueOnce(Response.json({ success: true }));
    expect((await call('confirm', { reason: '  Duplicado ', revision, amount: 1, deletedBy: 'otro' })).status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[5][1]?.body))).toEqual({ reason: 'Duplicado', revision });
  });
  it('bloquea confirmaciones sin revisión o motivo', async () => {
    for (const body of [{ reason: 'Duplicado' }, { reason: '     ', revision }]) {
      fetchMock.mockResolvedValueOnce(Response.json({ active: true }));
      expect((await call('confirm', body)).status).toBe(400);
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

it('consulta la caja del ciclo del grupo y separa anulaciones del saldo', async () => {
  const path = 'manage/groups/group/movements';
  const audit = { voucher_id: 'v', reason: 'Error', amount: 5, local_time: '2026-01-02 14:00' };
  fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group))
    .mockResolvedValueOnce(Response.json({ year: 2026, balance: 20, entries: [
      { id: 'v:1', kind: 'payment', title: 'Pago de Vera - Ana', amount: 20, balanceAfter: 20, detail: 'privado' },
    ], reversals: [audit, { ...audit, amount: 2 }, { ...audit, voucher_id: 'otro', local_time: '2027-01-02 12:00' }] }));
  const data = await (await mobileGateway(request(path), path.split('/'))).json();
  expect(fetchMock.mock.calls[2][0]).toBe('/charges/group/group-1/cash-statement/2026?audit=1');
  expect(data).toMatchObject({ year: 2026, balance: 20, entries: [{ amount: 20 }], reversals: [{ total: 7 }] });
  expect(JSON.stringify(data)).not.toContain('privado');
});

it('separa homónimos, limita las fichas al grupo y protege los datos bancarios del reparto', async () => {
  const id = '20000000-0000-4000-8000-000000000001';
  const path = 'manage/groups/group/movements/' + id;
  const lines = ['member-1', 'former', 'member-1'].map((member, index) => ({
    member, id: String(index), name: 'Vera - Ana', type: 'fee', amount: 10, fine: 1, period: '2026-02',
  }));
  for (const total of [30.15, 29.99]) {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group))
      .mockResolvedValueOnce(Response.json({ id, total, lines, photo: true, origin_account: 'privado' }));
    const res = await mobileGateway(request(path), path.split('/'));
    if (total < 30) expect(res.status).toBe(409);
    else {
      const data = await res.json();
      expect(data).toMatchObject({ photoMember: 'member-1', unassigned: 0.15, people: [
        { memberId: 'member-1', total: 20 }, { total: 10 },
      ] });
      expect(JSON.stringify(data)).not.toMatch(/former|privado/);
      expect(fetchMock.mock.calls[2][0]).toBe('/charges/group/group-1/vouchers/' + id);
    }
  }
});

it('limita los resultados al grupo autorizado y omite datos privados', async () => {
  const path = 'manage/groups/group/activities';
  const id = '10000000-0000-4000-8000-000000000001';
  const row = { id, name: 'Feria', archived: false, cost: 20, funded: 20, payments: 15, sales: 10, recovered: 20, gain: 5 };
  fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group))
    .mockResolvedValueOnce(Response.json([{ ...row, buyerNote: 'privado' }]));
  const result = await mobileGateway(request(path), path.split('/'));
  expect(fetchMock.mock.calls[2][0]).toBe('/extra-activities/group/group-1?view=results');
  expect(await result.json()).toEqual([row]);
});

it('comprueba el intento solo en el grupo autorizado y sin reenviar cargos', async () => {
  const member = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const attempt = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
  const path = 'manage/groups/group/payment/' + member + '/check/' + attempt;
  const check = () => mobileGateway(new Request(request(path), { method: 'POST' }), path.split('/'));
  for (const value of [{ active: true }, group, { active: true }, { ...group, members: [{ id: member }] },
    { status: 'applied', voucherId: 'v', total: 1235, extra: 'privado' }]) fetchMock.mockResolvedValueOnce(Response.json(value));
  expect((await check()).status).toBe(404);
  expect(await (await check()).json()).toEqual({ status: 'applied', voucherId: 'v', total: 1235 });
  expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/charges/group/group-1/member/' + member + '/payment-attempt/' + attempt + '/check');
});

it('limita la participación móvil al aporte propio sin revelar el principal ni el porcentaje sobre la deuda', async () => {
  const path = 'member/participation/11111111-1111-4111-8111-111111111111';
  const position = { myFunded: 20, myPercent: 10, myEarned: 1, outstanding: 15, myCapitalReturned: 5 };
  fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({
    enabled: true, inUse: 15, earned: 1, buckets: {}, ventures: [
      { kind: 'loan', principal: 200, title: 'Nombre privado', ...position, positions: { fee: position } },
    ],
  }));
  const response = await mobileGateway(request(path + '?view=own'), path.split('/'));
  const [item] = (await response.json()).ventures;
  expect(item).toMatchObject({ title: 'Préstamo', myFunded: 20, positions: { fee: { outstanding: 15 } } });
  expect(item).not.toHaveProperty('principal');
  expect(item).not.toHaveProperty('myPercent');
  expect(item.positions.fee).not.toHaveProperty('myPercent');
});

describe('cuentas adicionales del socio', () => {
  const id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const load = () => mobileGateway(request('member/groups/group?cuenta=' + id), ['member', 'groups', 'group']);

  it('no pide saldos si la cuenta no pertenece al socio en este grupo', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group));
    expect((await load()).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('usa la misma adicional en cargos, préstamos y cierre', async () => {
    const extraAccounts = [{ id, label: 'Cuenta 2' }];
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }))
      .mockResolvedValueOnce(Response.json({ ...group, extraAccounts }))
      .mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json({ systemTime: '2026-12-01T12:00:00Z' }))
      .mockResolvedValueOnce(Response.json({ status: 'pending' }));
    expect(await (await load()).json()).toMatchObject({ selectedAccount: id, extraAccounts, closeout: null });
    expect(fetchMock.mock.calls.slice(2).map(call => call[0])).toEqual([
      '/charges/user/' + id + '/group/group-1', '/loans/user/' + id + '/group/group-1',
      '/time', '/charges/closeout/mine/group/group?cuenta=' + id,
    ]);
  });
});

it.each(['participation', 'history'])('envía la cuenta adicional al consultar %s', async section => {
  const id = '10000000-0000-4000-8000-000000000001';
  const account = '10000000-0000-4000-8000-000000000002';
  const path = 'member/' + section + '/' + id;
  fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({ enabled: false }));
  expect((await mobileGateway(request(path + '?view=own&cuenta=' + account), path.split('/'))).status).toBe(200);
  expect(fetchMock.mock.calls[1][0]).toBe('/capital/mine/' + id + '/' + section + '?cuenta=' + account);
});

it('presenta el ahorro a cargo por separado sin avisos exclusivos del titular', async () => {
  const account = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  fetchMock.mockResolvedValueOnce(Response.json({ active: true }))
    .mockResolvedValueOnce(Response.json([{ ...group, account, label: 'SOMA', notify: false, activity: [{id:'private'}] }]))
    .mockResolvedValueOnce(Response.json({ systemTime: '2026-12-01T12:00:00Z' }))
    .mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([]));
  const path = 'member/responsibilities';
  const result = await mobileGateway(request(path), path.split('/'));
  expect(await result.json()).toMatchObject([{ account: { id: account, label: 'SOMA' }, activity: [], card: { savings: {saved: 0} } }]);
});

it.each(['member/panel', 'member/responsibilities'])('entrega en %s las multas incluidas y el cálculo por concepto', async path => {
  const club = { ...group, account: 'account', label: 'SOMA', modules_config: {
    fees: { fineType: 'step_cumulative', fineInitialPercentage: 12.5, fineDailyPercentageStep: 2.5 },
    loans: { fineType: 'step_cumulative', fineInitialPercentage: 50, fineDailyPercentageStep: 5 },
  } };
  const charges = ['fee', 'loan_interest', 'loan_capital'].map((type, i) => ({
    id: type, group_id: club.id, type, period: '2026-09', amount: i === 2 ? 100 : 20,
    status: 'pending', paid_amount: 0, due_date: i ? '2026-09-16T04:59:59Z' : '2026-09-13T04:59:59Z',
  }));
  const time = { systemTime: '2026-10-15T15:00:00Z' };
  const responses = path === 'member/panel' ? [charges, [], time] : [time, charges, []];
  for (const value of [{ active: true }, [club], ...responses]) fetchMock.mockResolvedValueOnce(Response.json(value));
  const [result] = await (await mobileGateway(request(path), path.split('/'))).json();
  expect(result.card.due).toMatchObject({ overdueTotal: 197.5, overdueFines: 57.5, fineLines: [
    { id: 'fee', fine: 18.5, breakdown: [{ amount: 2.5 }, { amount: 16 }] },
    { id: 'loan_interest', fine: 39, breakdown: [{ amount: 10 }, { amount: 29 }] },
  ] });
});

describe('Mi negocio en la aplicación', () => {
  it.each(['recipes/preview', 'amend', 'recount', 'options', 'identity', 'stock-batch', 'counter-cart', 'counter-sale', 'opening', 'invoice-read', 'invoice', 'cost-defaults', 'supplier', 'contact', 'catalog-image', 'catalog-media', 'catalog-offer', 'catalog-stats', 'supply', 'receive', 'minimum'])('limita %s a POST del negocio autenticado', async key => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    const path = 'business/' + key;
    expect((await mobileGateway(request(path), path.split('/'))).status).toBe(404);
    const post = new Request(request(path), { method: 'POST', body: '{}' });
    expect((await mobileGateway(post, path.split('/'))).status).toBe(200);
    expect(fetchMock).toHaveBeenLastCalledWith('/businesses/me/' + key, expect.objectContaining({ method: 'POST' }), token());
  });
  it('solo acepta el negocio de la sesión y una lista cerrada de rutas', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    const denied = await mobileGateway(request('business', token('admin','admin')), ['business']);
    expect(denied.status).toBe(403);
    for (const path of ['business/insights/2026-13', 'business/insights/2026-10/other', 'business/other', 'business/products/another/photo', 'business/offers']) {
      expect((await mobileGateway(request(path), path.split('/'))).status).toBe(404);
    }
    expect(fetchMock.mock.calls.every(([path]) => path === '/auth/session')).toBe(true);
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({ shop: null }));
    expect(await (await mobileGateway(request('business'), ['business'])).json()).toEqual({ shop: null });
    expect(fetchMock).toHaveBeenCalledWith('/businesses/me', expect.anything(), token());
  });
  it('solo permite leer la fotografía y el costo de una versión de receta', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    const base = 'business/recipes/11111111-1111-4111-8111-111111111111/';
    for (const path of [base + 'cost', base + 'photo', base + 'thumbnail', base.replace('recipes', 'products') + 'thumbnail', base + 'cost/13', base + 'cost/10000']) {
      expect((await mobileGateway(request(path), path.split('/'))).status).toBe(200);
      expect(fetchMock).toHaveBeenLastCalledWith('/businesses/me/' + path.slice(9), expect.anything(), token());
      const post = new Request(request(path), { method: 'POST', body: '{}' });
      expect((await mobileGateway(post, path.split('/'))).status).toBe(404);
    }
    for (const path of [base + 'cost/0', base + 'cost/10001', base + 'cost/1.5', base + 'cost/3/extra', base + 'other', base + 'photo/extra', 'business/recipes/invalid/cost']) {
      expect((await mobileGateway(request(path), path.split('/'))).status).toBe(404);
    }
  });
  it('permite solo el cursor de cotización válido para consultar el historial', async () => {
    fetchMock.mockImplementation(async () => Response.json({ quotes: [], moreQuotes: false }));
    const path = 'business/quotes/11111111-1111-4111-8111-111111111111';
    expect((await mobileGateway(request(path),path.split('/'))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith('/businesses/me/quotes/' + path.split('/')[2], expect.anything(), token());
    const photo = path + '/photo';
    expect((await mobileGateway(request(photo), photo.split('/'))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith('/businesses/me/quotes/' + path.split('/')[2] + '/photo', expect.anything(), token());
    const thumbnail = path + '/thumbnail';
    expect((await mobileGateway(request(thumbnail), thumbnail.split('/'))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith('/businesses/me/quotes/' + path.split('/')[2] + '/thumbnail', expect.anything(), token());
    for (const invalid of [thumbnail+'/extra','business/quotes/otro/thumbnail','business/quotes/otro',path+'/extra',photo+'/extra','business/quotes/otro/photo']) {
      expect((await mobileGateway(request(invalid),invalid.split('/'))).status).toBe(404);
    }
  });
  it('consulta el mes del negocio autenticado', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    const path = 'business/insights/2026-12';
    expect((await mobileGateway(request(path),path.split('/'))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith('/businesses/me/insights/2026-12', expect.anything(), token());
  });
  it('reenvía las cotizaciones al servidor con el token de la app', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json({ cost: 1240 }));
    const body = JSON.stringify({ quantity: 12, save: false });
    const post = new Request(request('business/quotes'), { method: 'POST', body });
    expect((await mobileGateway(post, ['business', 'quotes'])).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith('/businesses/me/quotes', expect.objectContaining({ method: 'POST', body }), token());
  });
});

describe('Agenda del negocio en Android', () => {
  it.each(['link-expense', 'customers', 'orders', 'collections', 'payment-due', 'status', 'reschedule', 'purchase', 'discard', 'preview', 'produce', 'finish', 'catalog', 'review', 'sale-preview', 'sale-book', 'sale-payment', 'sale-receipt', 'sale-status', 'cash'])('restringe %s al negocio de la sesión', async (part) => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    const path = 'business/' + part;
    const post = new Request(request(path), { method: 'POST', body: '{}' });
    expect((await mobileGateway(post, path.split('/'))).status).toBe(200);
    expect(fetchMock).toHaveBeenLastCalledWith('/businesses/me/' + part, expect.objectContaining({ method: 'POST' }), token());
    const invalid = new Request(request(path + '/otro'), { method: 'POST', body: '{}' });
    expect((await mobileGateway(invalid, [...path.split('/'), 'otro'])).status).toBe(404);
  });
});

it.each(['POST', 'GET'])('limita %s de renovaciones a la sesión del socio', async method => {
  fetchMock.mockImplementation(async () => Response.json({ active: true }));
  const req = new Request(request('renewals'), { method, body: method === 'POST' ? '{}' : undefined });
  expect((await mobileGateway(req, ['renewals'])).status).toBe(200);
  expect(fetchMock).toHaveBeenLastCalledWith('/subscriptions/me', expect.anything(), token());
});

describe('native service administration', () => {
  const admin = token('admin','admin');
  const path = 'manage/services';
  it.each(['', '/plan', '/instructions', '/review', '/proof/123'])('blocks members before accessing subscriptions %s', async suffix => {
    fetchMock.mockResolvedValueOnce(Response.json({ active:true }));
    expect((await mobileGateway(request(path+suffix),(path+suffix).split('/'))).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('restricts proof paths and forwards only supported actions',async()=>{
    fetchMock.mockImplementation(async()=>Response.json({active:true}));
    const invalid = path+'/proof/invalid';
    expect((await mobileGateway(request(invalid,admin),invalid.split('/'))).status).toBe(404);
    for(const suffix of ['', '/review', '/plan', '/instructions']){
      const route=path+suffix;
      const req=new Request(request(route,admin),{method:'POST',body:'{}',headers:{Authorization:'Bearer '+admin,'Content-Type':'application/json'}});
      expect((await mobileGateway(req,route.split('/'))).status).toBe(200);
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/subscriptions'+suffix);
    }
  });
  it('combines current receipts once and preserves the grace deadline',async()=>{
    fetchMock.mockResolvedValueOnce(Response.json({active:true})).mockResolvedValueOnce(Response.json({
      today:'2026-12-10',plans:[],groups:[],pending:[],users:[{first_name:'Ana',last_name:'Vera'}],
      events:[{id:'1',target:'a',plan:'personal',service:'personal',action:'payment',ends:'2026-12-10',accessUntil:'2026-12-12',recordedOn:'2026-12-01',cents:250,units:1}],
      payouts:[{day:'2026-12-01',cents:75},{day:'2026-11-01',cents:50}]
    }));
    const data=await (await mobileGateway(request(path,admin),path.split('/'))).json();
    expect(data.users[0].name).toBe('Vera - Ana');
    expect(data.summary).toMatchObject({total:325,grace:1,active:0,expired:0});
    expect(data.payouts).toHaveLength(1);
  });
});

it('projects one paid renewal at current terms and keeps gifts out of receipts', async () => {
  const event = { id:'1',target:'a',plan:'personal',service:'personal',action:'payment',ends:'2027-01-05',recordedOn:'2026-12-05',cents:200,units:1 };
  fetchMock.mockResolvedValueOnce(Response.json({active:true})).mockResolvedValueOnce(Response.json({
    today:'2026-12-26',plans:[{code:'personal',cents:300}],groups:[],users:[],payouts:[],
    pending:[{target:'b',plan:'personal',cents:250}],
    events:[event,{...event,id:'2',target:'b'},{...event,id:'3',target:'c',action:'courtesy',cents:0},
      {...event,id:'4',target:'d',action:'pause'},{...event,id:'5',target:'e',ends:'2027-02-01'}]
  }));
  const data=await (await mobileGateway(request('manage/services',token('admin','admin')),['manage','services'])).json();
  expect(data.summary).toMatchObject({forecast:550,total:600});
});

it('keeps the collection month, settlement period and open advances separate', async () => {
  const payment = {id:'1',target:'a',plan:'personal',service:'personal',action:'payment',ends:'2027-03-01',recordedOn:'2026-12-29',cents:200,units:1,discount:50};
  const transfer = {id:'p',day:'2026-12-30',period:'2026-11',groupId:'g',paid:50,coveredSavings:50,coveredFund:50,savings:0,fund:50,cents:150,reconciliation:'matched',first_name:'Ana',last_name:'Vera',privateNote:'private'};
  fetchMock.mockResolvedValueOnce(Response.json({active:true})).mockResolvedValueOnce(Response.json({
    today:'2027-01-01',plans:[],groups:[],users:[],pending:[],
    events:[payment,{...payment,id:'2',action:'courtesy',cents:0},{...payment,id:'3',action:'pause'}],
    payouts:[transfer,{...transfer,id:'q',reconciliation:'voided'}]
  }));
  const data=await (await mobileGateway(request('manage/services',token('admin','admin')),['manage','services'])).json();
  expect(data.collections).toMatchObject([
    {month:'2027-01',total:0,matched:0,flagged:0},
    {month:'2026-12',total:500,amounts:{personal:200},payments:['1'],groups:300,matched:150,flagged:150}
  ]);
  expect(data.collections[1].transfers[0]).toMatchObject({name:'Vera - Ana',outstanding:50,coveredSavings:50,period:'2026-11'});
  expect(data.collections[1].transfers[0]).not.toHaveProperty('privateNote');
});

describe('Equipos de Mi negocio', () => {
  const base = 'workspaces/11111111-1111-4111-8111-111111111111/';
  it('limita las rutas del equipo por método, identificador y operación', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    for (const path of ['workspaces/inbox', base + 'team', base + 'invitations', base + 'orders', base + 'production']) {
      expect((await mobileGateway(request(path), path.split('/'))).status).toBe(200);
    }
    for (const path of ['workspaces/reply', base + 'team', base + 'invitations', base + 'cancel']) {
      const post = new Request(request(path), { method: 'POST', body: '{}' });
      expect((await mobileGateway(post, path.split('/'))).status).toBe(200);
      expect(fetchMock).toHaveBeenLastCalledWith('/businesses/' + path, expect.objectContaining({ method: 'POST' }), token());
    }
    for (const path of ['workspaces/reply', 'workspaces/me/team', base + 'cancel', base + 'cash', base + 'team/more']) {
      expect((await mobileGateway(request(path), path.split('/'))).status).toBe(404);
    }
    const post = new Request(request(base + 'orders'), { method: 'POST', body: '{}' });
    expect((await mobileGateway(post, (base + 'orders').split('/'))).status).toBe(404);
  });
});

describe('lectura de comprobante desde Caja', () => {
  const member = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const path = 'manage/groups/group/payment/' + member + '/ocr';
  const read = async (body: unknown, status = 200) => {
    for (const data of [{ active: true }, { ...group, members: [{ id: member }] }]) {
      fetchMock.mockResolvedValueOnce(Response.json(data));
    }
    fetchMock.mockResolvedValueOnce(Response.json([], { status }));
    return mobileGateway(new Request(request(path), { method: 'POST', headers: { authorization: 'Bearer ' + token(),
      'content-type': 'application/json' }, body: JSON.stringify(body) }), path.split('/'));
  };
  it('exige autorización del grupo antes de leer la foto', async () => {
    expect((await read({ imageBase64: 'x' }, 403)).status).toBe(403);
  });
  it('no busca imágenes de comprobantes ajenos', async () => {
    expect((await read({ intakeId: member })).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  // Requires local Tesseract and ~/.local/share/soma-ocr/spa.traineddata.
  it.runIf(process.env.SOMA_TEST_RECEIPT_OCR === '1')('lee una foto sin registrar el pago', async () => {
    const sharp = (await import('sharp')).default;
    const image = await sharp(Buffer.from(`<svg width="900" height="800">
      <rect width="900" height="800" fill="white"/>
      <g font-family="DejaVu Sans" font-size="42">
        <text x="80" y="100">Banco de prueba</text>
        <text x="80" y="200">Monto $119.50</text>
        <text x="80" y="300">Total debitado $119.80</text>
        <text x="80" y="400">Saldo disponible $900.00</text>
      </g></svg>`)).png().toBuffer();
    expect(await (await read({ imageBase64: image.toString('base64') })).json()).toEqual({ cents: 11950 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  }, 15000);
  it('una foto inválida no genera un pago', async () => {
    expect((await read({ imageBase64: 'bad' })).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('operaciones nativas con ahorro', () => {
  const member = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const id = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
  const base = 'manage/groups/group/payment/' + member;
  const config = { ...group, members: [{ ...group.members[0], id: member }],
    modules_config: { extraSavings: { enabled: true }, fees: { skipDecember: true } } };
  const post = (suffix: string, body: unknown, third: unknown) => {
    for (const value of [{ active: true }, config, third, { voucherId: 'v' }])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    const path = base + suffix;
    const req = new Request(request(path), { method: 'POST', body: JSON.stringify(body),
      headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' } });
    return mobileGateway(req, path.split('/'));
  };
  const receipt = [{ intakeId: id, parsed: { amount: 20, transactionId: 'ABC' } }];
  const deposit = { kind: 'extra', cents: 2000, day: '2026-11-30', intakeId: id };
  it.each([{ day: '2026-11-31' }, { cents: 2001 }, { intakeId: member }, { kind: 'december' },
    { day: '2026-12-01' }, { day: '2027-01-01' }])('rechaza datos inválidos %j', async patch => {
    expect((await post('/deposit', { ...deposit, ...patch }, receipt)).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it.each([['extra', '2026-11-30', '/extra-savings/group/group-1/deposits'],
    ['december', '2026-12-01', '/charges/group/group-1/voluntary-savings']])('aplica %s', async (kind, day, route) => {
    expect((await post('/deposit', { ...deposit, kind, day, userId: 'otro' }, receipt)).status).toBe(200);
    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(url).toBe(route);
    expect(JSON.parse(String(init?.body))).toMatchObject({ userId: member, amount: 20, transactionId: 'ABC', intakeId: id });
  });
  it.each([['undo', 'ayer', 409], ['notify', null, 403], ['undo', null, 200]])('valida %s y estado %s', async (kind, undone, status) => {
    const response = await post('/operations', { id, kind }, [{ id, undone_at: undone, snapshot: { kind: 'pay_with_savings' } }]);
    expect(response.status).toBe(status);
    expect(fetchMock).toHaveBeenCalledTimes(status === 200 ? 4 : 3);
  });
});

describe('herramientas nativas de Caja', () => {
  const path = 'manage/groups/group/';
  const load = (suffix: string, role = 'user') => {
    const url = path + suffix;
    return mobileGateway(request(url, token('admin-id', role)), url.split('/'));
  };
  it.each(['admin', 'user'])('abre Capital del grupo en la sesión de %s', async role => {
    const books = { enabled: true, cycleYear: 2026, members: [], ventures: [] };
    for (const value of [{ active: true }, group, books, { enabled: true }, [], []])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    const response = await load('capital/summary', role);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ books, deposits: [], withdrawals: [] });
    expect(fetchMock.mock.calls.slice(2).map(call => call[0])).toEqual([
      '/capital/group/group-1', '/extra-savings/group/group-1/settings',
      '/extra-savings/group/group-1/withdrawals', '/extra-savings/group/group-1/deposits',
    ]);
  });
  it.each(['admin', 'user'])('consulta la siguiente página de retiros para %s sin cambiar de grupo', async role => {
    const cursor = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
    const route = path + 'capital/withdrawals';
    const query = '?after=' + cursor + '&bucket=closed';
    for (const data of [{ active: true }, group, { enabled: true, cycleYear: 2026 }, [{ id: 'anterior' }]]) {
      fetchMock.mockResolvedValueOnce(Response.json(data));
    }
    const response = await mobileGateway(request(route + query, token('admin-id', role)), route.split('/'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ id: 'anterior' }]);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/extra-savings/group/group-1/withdrawals' + query);
  });
  it('consulta el historial directamente sin descargar los retiros en curso', async () => {
    const route = path + 'capital/withdrawals';
    for (const data of [{ active: true }, group, { enabled: true, cycleYear: 2026 }, []])
      fetchMock.mockResolvedValueOnce(Response.json(data));
    const response = await mobileGateway(request(route + '?only=closed', token('admin-id', 'user')), route.split('/'));
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/extra-savings/group/group-1/withdrawals?only=closed');
  });
  it('omite ahorro y retiros cuando el grupo no utiliza bolsas', async () => {
    for (const value of [{ active: true }, group, { enabled: false, cycleYear: 2026 }])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    expect(await (await load('capital/summary')).json()).toEqual({ books: { enabled: false, cycleYear: 2026 } });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it.each(['admin', 'user'])('aplica permisos y respeta el año configurado para %s', async role => {
    for (const data of [{ active: true }, { ...group, capital_books: true, modules_config: { fees: { enabled: true } } },
      { systemTime: '2025-12-31T12:00:00Z' }]) fetchMock.mockResolvedValueOnce(Response.json(data));
    expect(await (await load('tools', role)).json()).toEqual({ period: '2026-01', allowed: {
      fees: true, admin: false, activity: false, cycle: role === 'admin', capital: true, history: true, events: true,
    } });
  });
  it.each(['2027-01', '2026-13', '2026-00'])('no consulta eventos de %s', async period => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true })).mockResolvedValueOnce(Response.json(group));
    expect((await load('events/' + period)).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('consulta el mes seleccionado con el identificador del grupo autorizado', async () => {
    const rows = [{ type: 'payment_partial', amount: 22 }];
    for (const data of [{ active: true }, group, rows]) fetchMock.mockResolvedValueOnce(Response.json(data));
    expect(await (await load('events/2026-02')).json()).toEqual(rows);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/events/group/group-1?period=2026-02');
  });
});

it('acota los comprobantes al grupo y diferencia el cobro del período cubierto', async () => {
  const path = 'manage/groups/group/vouchers';
  const row = { id: 'a', amount: '12.34', group_id: group.id, date: '2026-12-28T10:00:00Z',
    notes: JSON.stringify({ regularizationChargeIds: ['c'], regularizationPeriod: '2027-02', internal: 'privado' }),
    allocations: [{ id: 'x', charge_id: 'c', charge_type: 'fee', period: '2027-01', member_name: 'Vera - Ana' }] };
  for (const data of [{ active: true }, group, [row, { ...row, group_id: 'otro' }, { ...row, notes: 'libre', id: 'b', allocations: null }]])
    fetchMock.mockResolvedValueOnce(Response.json(data));
  const result = await mobileGateway(request(path), path.split('/'));
  const rows = await result.json();
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ day: '2026-12-28', total: 12.34, names: ['Vera - Ana'],
    periods: ['2027-02'], adjusted: [{ id: 'x', period: '2027-02' }] });
  expect(rows[0]).not.toHaveProperty('notes');
  expect(rows[1].count).toBe(0);
  expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/charges/group/group-1/vouchers');
});

it.each(['01', '12', '00', '13', '2025-01'])('consulta el mes de recepción %s solo dentro del ciclo del grupo', async month => {
  const path = 'manage/groups/group/vouchers/' + month;
  for (const data of [{ active: true }, group, []]) fetchMock.mockResolvedValueOnce(Response.json(data));
  const response = await mobileGateway(request(path), path.split('/'));
  if (['01', '12'].includes(month)) {
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/charges/group/group-1/vouchers?period=2026-' + month);
  } else {
    expect(response.status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }
});

describe('cargos del ciclo en Caja', () => {
  const member = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const record = {...group, members:[{...group.members[0], id:member, status:'active'}],
    modules_config:{fees:{enabled:true,amount:20,skipDecember:true},adminFee:{enabled:true,amount:0.5}}};
  const charge = {id:'a', type:'fee',period:'2026-01',user_id:member, amount:20,paid_amount:21,fine_amount:1,status:'paid',due_date:'2026-01-10T15:00:00Z'};
  async function call(action:string, body?:unknown, rows: unknown[] = [], role='admin') {
    fetchMock.mockReset();
    for (const data of [{active:true},record,rows,{created:1,systemTime:'2026-01-01T12:00:00Z'}])
      fetchMock.mockResolvedValueOnce(Response.json(data));
    const path = 'manage/groups/group/cycle/' + action;
    const req = request(path, token('admin',role));
    return mobileGateway(body ? new Request(req,{method:'POST',body:JSON.stringify(body)}) : req,path.split('/'));
  }
  it('reserva la creación al administrador general',async()=>{
    expect((await call('editor',undefined,[],'user')).status).toBe(403);
    expect((await call('confirm',{},[],'user')).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('impide duplicados y revalida al confirmar sin confiar en importes del teléfono',async()=>{
    const {version,initial} = await (await call('editor')).json();
    const plan = {...initial, feeMonths:[0], adminFeeMonths:[0]};
    const {revision,total,already} = await (await call('preview',{version,plan},[charge])).json();
    expect([total,already]).toEqual([0.5,1]);
    expect((await call('confirm',{version,plan,revision},[])).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect((await call('confirm',{version,plan,revision,amount:10},[charge])).status).toBe(200);
    const [url,options] = fetchMock.mock.calls.at(-1)!;
    expect(url).toBe('/groups/group-1/cycle-charges');
    expect(JSON.parse(String(options?.body))).toEqual({feeMonths:['2026-01'],adminFeeMonths:['2026-01'],agasajo:false,members:[{userId:member,types:['fee','adminFee']}]});
    for(const patch of [{feeMonths:[11]},{feeMonths:[0,0]},{members:{extra:['fee']}},{agasajo:true}])
      expect((await call('preview',{version,plan:{...plan,...patch}})).status).toBe(409);
  });
  it('distingue multas cobradas y congeladas del ahorro',async()=>{
    const result = await call('fees',undefined,[charge,{...charge,id:'b',type:'fine',amount:3,paid_amount:1,fine_amount:0,status:'partial'}],'user');
    const {lines} = await result.json();
    expect(lines[0]).toMatchObject({paid:2000,finePaid:100,pending:0});
    expect(lines[1]).toMatchObject({paid:0,pending:0,finePaid:100,fine:200});
  });
});

it('reserva la revisión y confirmación de ajustes al administrador de SOMA', async () => {
  for (const step of ['preview', 'confirm']) {
    const path = 'manage/groups/group/cycle/adjust-' + step;
    const body = { action: 'delete', periods: ['2026-01'], types: ['fee'] };
    for (const role of ['user', 'admin']) {
      fetchMock.mockReset();
      for (const data of [{active:true},group,{changed:1}]) fetchMock.mockResolvedValueOnce(Response.json(data));
      const req = new Request(request(path,token('actor',role)), {method:'POST',body:JSON.stringify(body)});
      const response = await mobileGateway(req,path.split('/'));
      if (role === 'user') {
        expect(response.status).toBe(403);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      } else {
        expect(response.status).toBe(200);
        expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/charges/group/group-1/cycle-adjustment/' + step);
      }
    }
  }
});

describe('entregas de gestión nativas', () => {
  const base = 'manage/groups/group/payouts';
  const payout = {
    id: 'p', period: '2026-01', total: 1, paid: 0.3, coveredSavings: 0.5, coveredFund: 0.2,
    items: [{ fullName: 'Vera - Ana', chargeId: 'private', outstanding: 0.4, amount: 1 }],
  };
  const data = {
    cycleYear: 2026, today: '2026-03-01', dueRevision: 'due', pending: [{ period: '2026-02', total: 1 }],
    config: { enabled: true, recipientUserId: 'u', since: '2026-01' },
    recipients: [{userId: 'u', fullName: 'Cuenta'}, {userId: 'private', fullName: 'Otra'}],
    payouts: [payout, {...payout, id: 'old', reversedAt: '2026-02-03'}],
  };
  async function call(role = 'admin', action = '', body = {}, overview = data) {
    fetchMock.mockReset();
    for (const d of [{ active: true }, group, overview, [{total: 1}]]) fetchMock.mockResolvedValueOnce(Response.json(d));
    const path = base + action;
    const req = request(path, token('actor', role));
    return mobileGateway(action ? new Request(req, {method:'POST', body: JSON.stringify(body)}) : req, path.split('/'));
  }
  it('separa anticipos de entregas vigentes y oculta perfiles y datos internos a delegados', async () => {
    const result = await (await call('user')).json();
    expect(result).toMatchObject({ delivered: 1, recipient: 'Cuenta' });
    expect(result.payouts[0].outstanding).toBe(0.4);
    expect(result.payouts[0].segments).toHaveLength(3);
    expect(result.payouts[1].outstanding).toBe(0);
    expect(JSON.stringify(result)).not.toContain('private');
    expect(result.revision).toBeUndefined();
    for (const path of ['/config','/reverse','/run']) {
      expect((await call('user',path)).status).toBe(403);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });
  it('rechaza una revisión desactualizada y transmite la revisión al corte', async () => {
    const {revision} = await (await call()).json();
    expect((await call('admin','/run',{revision},{...data,dueRevision:'new'})).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await (await call('admin','/run',{revision})).json()).toEqual({total:1});
    expect(fetchMock.mock.calls.at(-1)?.[1]?.headers).toEqual({'x-payout-revision':'due'});
  });
  it('valida cuenta, ciclo, motivo y entrega de este grupo', async () => {
    const {revision} = await (await call()).json();
    for (const patch of [{since:'2027-01'}, {recipientUserId:'unknown'}, {enabled:'true'}])
      expect((await call('admin','/config',{...data.config,revision,...patch})).status).toBe(400);
    for (const id of ['old','other'])
      expect((await call('admin','/reverse',{revision,id,reason:'Corrección'})).status).toBe(400);
    expect((await call('admin','/reverse',{revision,id:'p',reason:'    a  '})).status).toBe(400);
    expect((await call('admin','/reverse',{revision,id:'p',reason:' Corrección '})).status).toBe(200);
    expect(fetchMock.mock.calls.at(-1)?.[1]?.body).toBe('{"reason":"Corrección"}');
    expect((await call('admin','/config',{revision,...data.config})).status).toBe(200);
    expect(fetchMock.mock.calls.at(-1)?.[1]?.method).toBe('PUT');
  });
});

describe('actividades en herramientas de Caja', () => {
  const path = 'manage/groups/group/activity/list';
  const enabled = { ...group, modules_config: { extraActivity: { enabled: true } } };
  it('consulta el ciclo del grupo incluso sin actividades y excluye suspendidos', async () => {
    for (const value of [{ active: true }, enabled, [], { systemTime: '2026-12-12T12:00:00Z' }, []])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    const result = await mobileGateway(request(path, token('actor', 'admin')), path.split('/'));
    expect(await result.json()).toMatchObject({ year: 2026, months: 0, members: [], activities: [], lines: [] });
    expect(fetchMock.mock.calls[2][0]).toBe('/extra-activities/group/group-1');
  });
  it('respeta la denegación del servidor para un socio sin permisos y no consulta cargos', async () => {
    for (const value of [{ active: true }, enabled]) fetchMock.mockResolvedValueOnce(Response.json(value));
    fetchMock.mockResolvedValueOnce(Response.json({ message: 'Sin acceso' }, { status: 403 }));
    expect((await mobileGateway(request(path), path.split('/'))).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('cartera administrativa nativa', () => {
  const base = 'manage/groups/group/portfolio/';
  const enabled = { ...group, modules_config: { loans: { enabled: true, interestRate: 5 } } };
  it.each(['portfolio/list', 'portfolio/requests', 'reports/summary'])('revalida %s tras comprobar la sesión y los importes', async suffix => {
    const path = 'manage/groups/group/' + suffix;
    const read = (value: number, tag?: string) => {
      const req = request(path, token('actor', 'admin'));
      req.headers.set('X-Soma-Revalidate', '1');
      if (tag) req.headers.set('If-None-Match', tag);
      const months = Array.from({length:12}, (_, i) => ({month: '2026-' + String(i + 1).padStart(2, '0'),
        opening: 0, closing: 0, income: 0, outflow: 0}));
      const inputs = suffix === 'portfolio/list'
        ? [[], [], {systemTime: '2026-12-01T14:00:00Z'}, {availableLiquidity: value}, {year: 2026, loans: { interest: 1, expected: 0 }}]
        : suffix === 'portfolio/requests' ? [[], [{id:'a',amount:value}]]
        : [{year:2026,at:'2026-12-01T14:00:00Z',months,entries:[],chargeCoverage:[],transfers:[],physical:value,capital:0,after:0}];
      for (const row of [{active:true}, enabled, ...inputs]) fetchMock.mockResolvedValueOnce(Response.json(row));
      return mobileGateway(req, path.split('/'));
    };
    const first = await read(90);
    expect(first.status).toBe(200);
    const tag = first.headers.get('etag')!;
    expect(tag).toBeTruthy();
    expect((await read(90, tag)).status).toBe(304);
    const changed = await read(91, tag);
    expect(changed.status).toBe(200);
    expect(changed.headers.get('etag')).not.toBe(tag);
    fetchMock.mockResolvedValueOnce(Response.json({}, {status:401}));
    expect((await read(90, tag)).status).toBe(401);
  });
  it('abre el ciclo correcto sin exponer datos de otros módulos y separa intereses de capital', async () => {
    const path = base + 'list';
    for (const value of [{ active: true }, enabled, [], [], { systemTime: '2027-01-02T14:00:00Z' },
      { availableLiquidity: 90 }, { year: 2026, loans: { interest: 15, expected: 12 } }])
      fetchMock.mockResolvedValueOnce(Response.json(value));
    const response = await mobileGateway(request(path, token('actor','admin')), path.split('/'));
    expect(await response.json()).toMatchObject({ period:'2026-12', max:0, available:90, capital:0,
      interest:{paid:15,expected:12}, loans:[], lines:[] });
  });
  it('no ejecuta una eliminación mediante lectura y conserva los permisos del servidor', async () => {
    const path = base + 'delete';
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }));
    expect((await mobileGateway(request(path),path.split('/'))).status).toBe(405);
    const queue = base + 'requests';
    for (const value of [{ active: true }, enabled]) fetchMock.mockResolvedValueOnce(Response.json(value));
    fetchMock.mockResolvedValueOnce(Response.json({message:'Sin acceso'},{status:403})).mockResolvedValueOnce(Response.json([]));
    expect((await mobileGateway(request(queue),queue.split('/'))).status).toBe(403);
  });
});

describe('reloj de administración', () => {
  const path = ['manage', 'clock'];
  const send = (body: object) => mobileGateway(new Request(request('manage/clock', token('owner', 'admin')), {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token('owner', 'admin') },
  }), path);
  const expected = { expectedOffset: 0, expectedSimulated: false };
  it('no permite entrar con una cuenta de socio', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }));
    expect((await mobileGateway(request('manage/clock'), path)).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('exige una fecha real o la restauración explícita', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    for (const body of [expected, { ...expected, targetDate: '2027-02-29T05:00:00.000Z' }, { targetDate: null }]) {
      expect((await send(body)).status).toBe(400);
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it.each([null, '2027-01-01T05:00:00.000Z'])('envía solo la revisión y la hora %s', async (targetDate) => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    expect((await send({ ...expected, targetDate, other: true })).status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe('/time');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ ...expected, targetDate });
  });
});

describe('administración nativa de finanzas personales', () => {
  const owner = '12345678-1234-4123-9123-123456789abc';
  const call = (suffix: string, method = 'GET', body?: object, role = 'admin') => {
    const path = 'manage/personal' + suffix;
    const req = new Request('https://example.test/api/mobile/' + path, {
      method, headers: { Authorization: 'Bearer ' + token('actor', role), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return mobileGateway(req, path.split('?')[0].split('/'));
  };
  beforeEach(() => { fetchMock.mockImplementation(async () => Response.json({ active: true })); });
  it('deniega a socios incluso si conocen al titular y valida la cuenta', async () => {
    expect((await call('/' + owner, 'GET', undefined, 'user')).status).toBe(403);
    expect((await call('/me')).status).toBe(400);
    expect((await call('/' + owner + '/transactions', 'POST', { userId: owner })).status).toBe(400);
    expect((await call('/' + owner + '/remove', 'POST', {})).status).toBe(404);
    expect((await call('/' + owner + '/profile', 'POST', {openingBalance: 9,openingBalanceDate:'2027-02-29'})).status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it('dirige cada escritura a la persona indicada sin usar me', async () => {
    expect((await call('/' + owner + '/transactions', 'POST', { amount: 2 })).status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe('/personal-management/' + owner + '/transactions');
    expect((await call('/' + owner + '/loans/other/payments', 'POST', {})).status).toBe(404);
    expect((await call('/' + owner + '/remove', 'POST', { confirmOwner: owner })).status).toBe(404);
  });
  it('omite datos privados innecesarios en la lista y bloquea un panel ajeno', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json([
      {id:owner, first_name:'Ana',last_name:'Vera',balance:'20.50',telefono:'privado',opening_balance_date:'2026-01-10'},
    ]));
    expect(await (await call('')).json()).toEqual([{id:owner,name:'Vera - Ana',balance:20.5,since:'2026-01-10'}]);
    fetchMock.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({profile:{user_id:'other'}}));
    expect((await call('/' + owner + '?month=2026-12')).status).toBe(409);
  });
});

it('vincula los avisos solo por POST con la sesión del socio', async () => {
  fetchMock.mockImplementation(async () => Response.json({ registration: 'ok' }));
  const path = 'notifications/device';
  const send = (auth: string, method = 'POST') => mobileGateway(
    new Request(request(path,auth), { method, body: method === 'POST' ? '{}' : undefined }), path.split('/'));
  expect((await send(token('admin','admin'))).status).toBe(403);
  expect((await send(token(),'GET')).status).toBe(405);
  expect((await send(token())).status).toBe(200);
  expect(fetchMock).toHaveBeenLastCalledWith('/events/device',expect.objectContaining({method:'POST'}),token());
});

it('aísla la bandeja global de las cuentas de socios y rechaza escrituras', async () => {
  fetchMock.mockImplementation(async () => Response.json([]));
  const route = 'manage/inbox';
  const get = (auth:string, method='GET') => mobileGateway(new Request(request(route,auth),{method}),route.split('/'));
  expect((await get(token())).status).toBe(403);
  expect((await get(token('admin','admin'),'POST')).status).toBe(405);
  expect((await get(token('admin','admin'))).status).toBe(200);
  expect(fetchMock).toHaveBeenLastCalledWith('/events/inbox',expect.anything(),token('admin','admin'));
});

it('consulta las vinculaciones sin aceptar una cuenta en la ruta', async () => {
  fetchMock.mockImplementation(async () => Response.json([]));
  const route = 'notifications/security';
  expect((await mobileGateway(request(route), route.split('/'))).status).toBe(200);
  expect(fetchMock).toHaveBeenLastCalledWith('/events/security', expect.anything(), token());
  expect((await mobileGateway(request(route + '/otro'), [...route.split('/'), 'otro'])).status).toBe(404);
});

describe('Negocios desde Administración', () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const call = (suffix: string, role = 'admin', body?: object) => {
    const path = 'manage/business' + suffix;
    return mobileGateway(new Request('https://example.test/api/mobile/' + path, {
      method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token('actor', role) },
      body: body ? JSON.stringify(body) : undefined,
    }), path.split('/'));
  };
  it('no admite socios, cambios de titular por cuerpo ni rutas de otros módulos', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    expect((await call('', 'user')).status).toBe(403);
    expect((await call('/' + owner, 'user')).status).toBe(403);
    expect((await call('/me')).status).toBe(400);
    expect((await call('/' + owner + '/team')).status).toBe(404);
    expect((await call('/' + owner + '/products','admin',{ownerId:owner})).status).toBe(400);
    expect(fetchMock.mock.calls.every(([url]) => url === '/auth/session')).toBe(true);
  });
  it('conserva el mismo titular en la gestión y la web', async () => {
    fetchMock.mockImplementation(async () => Response.json({ active: true }));
    for (const path of ['', '/catalog', '/recipes/' + owner + '/cost']) {
      expect((await call('/' + owner + path)).status).toBe(200);
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/businesses/admin/' + owner + path);
    }
    expect((await call('/' + owner + '/products','admin',{name:'Pan'})).status).toBe(200);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/businesses/admin/' + owner + '/products');
  });
});
