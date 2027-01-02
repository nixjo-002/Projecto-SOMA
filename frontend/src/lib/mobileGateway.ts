import {mobileClosing,closingActions} from './mobileClosing';
import { mobileDirectory, directoryReads, directoryWrites } from './mobileDirectory';
import { mobileNotices, noticeReads, noticeWrites } from './mobileNotices';
import {mobileSettings} from './mobileSettings';
import {mobileRoster,rosterActions} from './mobileRoster';
import {mobileCapital,capitalWrites} from './mobileCapital';
import {mobileReports,reportRead,reportWrite} from './mobileReports';
import { mobilePortfolio } from './mobilePortfolio';
import { mobileActivities } from './mobileActivities';
import { adminFeePayoutConfigBody, loanRequestPayload } from './apiPayloads';
import { cycleMonths, defaultSince, deliveredTotal, nextCutDay, payoutOutstanding, payoutSegments, type AdminFeePayoutOverview } from './adminFeePayouts';
import { cycleBalances, cycleEditor, reviewCycle } from './mobileCycle';
import { mobileVouchers } from './mobileVouchers';
import { cashToolAccess } from './cashToolAccess';
import { depositOptions, receiptDeposit, savingsActions } from './mobilePaymentOptions';
import { mobileServices } from './mobileServices';
import type { CashStatementData } from './cashStatement';
import { cashPaymentDetail, reversalHistory, historyConcept, mobileMemberHistory, type MemberReport } from './mobileMemberHistory';
import { createHash } from 'node:crypto';
import { paymentBatch, paymentFamily, paymentLines, type PaymentReceipt } from './mobilePayment';
import { ecuadorDay } from './memberPanel';
import { fromCents, toCents } from '../utils/money';
import { buildLoanSchedule, maxLoanTermForCycle } from './loanSchedule';
import { memberStatusView, type AdminLoanRequest, type MemberLoanRequests } from './loanRequests';
import { backendFetch } from './backendFetch';
import { buildLoanViews, computeKpis, enrichAll, type RawCharge } from './memberFinance';
import { buildMemberGroupView } from './mobileMemberView';
import { buildMobileAccountStatement, buildMobileCash, buildMobileFlows, buildMobilePersonalOverview, buildMobilePersonalStatement, buildMobileSomaFund } from './mobilePersonalView';
import { ecuadorToday } from '@/components/admin/personal/format';
import type { MemberCloseout } from './memberCloseout';
import { formatMemberName, type MemberNameParts } from './memberName';
import { buildCashView, cashPeriods, type CashMember } from './mobileCashView';
import { buildReceiptsView, type ReceiptRowInput } from './mobileReceiptsView';
import { API_BODY_LIMIT, bodyErrorResponse, readJsonLimited } from './requestBody';
import { backendProfilePath } from './profileProxy';
import { withMobileProfileView } from './profile';

class UpstreamError extends Error {
  constructor(public status: number, public data: unknown) { super('Mobile upstream failed'); }
}

type Member = MemberNameParts & { id: string; avatar?: string | null; status: string; family_head_id?: string | null };
type Group = { icon?: string; managed?: { id: string; label: string }[]; extraAccounts?: { id: string; label: string }[]; id: string; name: string; slug: string; cycle_year: number; member_count: number; can_manage?: boolean; loans_enabled?: boolean; failed_months_limit?: number; members?: Member[]; modules_config?: Record<string, unknown> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERSONAL_WRITES: { method: string; shape: (string | null)[] }[] = [
  { method: 'PUT', shape: ['interest'] },
  { method: 'POST', shape: ['interest', 'accruals', null, 'reconcile'] },
  { method: 'POST', shape: ['transactions'] },
  { method: 'POST', shape: ['transactions', null, 'void'] },
  { method: 'POST', shape: ['obligations'] },
  { method: 'POST', shape: ['obligations', null, 'confirm'] },
  { method: 'POST', shape: ['obligations', null, 'postpone'] },
  { method: 'POST', shape: ['obligations', null, 'deactivate'] },
  { method: 'POST', shape: ['plans'] },
  { method: 'PUT', shape: ['plans', null] },
  { method: 'POST', shape: ['plans', null, 'complete'] },
  { method: 'POST', shape: ['plans', null, 'cancel'] },
  { method: 'POST', shape: ['goals'] },
  { method: 'PUT', shape: ['goals', null] },
  { method: 'POST', shape: ['goals', null, 'movements'] },
  { method: 'POST', shape: ['goals', null, 'archive'] },
  { method: 'POST', shape: ['goals', null, 'debt'] },
  { method: 'POST', shape: ['loans'] },
  { method: 'POST', shape: ['loans', null, 'payments'] },
  { method: 'POST', shape: ['loans', null, 'postpone'] },
  // Grupos que administra y suma al total bajo gestión.
  { method: 'POST', shape: ['groups'] },
  { method: 'POST', shape: ['groups', null, 'unlink'] },
  // Efectivo (docs/efectivo.md): activarlo o quitarlo, y retirar/depositar.
  { method: 'PUT', shape: ['cash'] },
  { method: 'POST', shape: ['cash', 'transfers'] },
  { method: 'POST', shape: ['fund', 'income'] },
];

/**
 * Ruta del backend para una escritura de «Mis finanzas» desde la app, o null si no está en la
 * lista. `null` en la forma = un id (UUID). Siempre `/personal-management/me/...`.
 */
export function personalWriteRoute(method: string, parts: string[]): string | null {
  const match = PERSONAL_WRITES.some(({ method: allowed, shape }) =>
    allowed === method && shape.length === parts.length && shape.every((piece, i) => (piece === null ? UUID.test(parts[i]) : piece === parts[i])));
  return match ? `/personal-management/me/${parts.join('/')}` : null;
}

/** La sesión que la app guarda, a partir de la respuesta del ingreso de Nest (contraseña,
 * código de vinculación o huella/PIN: las tres responden igual). */
function appSession(data: { token: string; role: string; user?: Record<string, unknown> }) {
  const claims = JSON.parse(Buffer.from(data.token.split('.')[1], 'base64url').toString());
  const user = data.user as (MemberNameParts & { first_name?: unknown; second_name?: string | null; nickname?: unknown; avatar?: unknown }) | undefined;
  // Perfil (docs/perfil.md): el saludo usa el apodo si lo hay; el nombre completo, el real.
  const nickname = typeof user?.nickname === 'string' && user.nickname.trim() ? user.nickname.trim() : null;
  return {
    token: data.token,
    role: data.role,
    sessionId: claims.sid,
    expiresAt: claims.exp * 1000,
    user: {
      id: claims.sub,
      name: user ? formatMemberName({ ...user, last_name: user.second_name }) : 'Administración SOMA',
      firstName: nickname ?? (typeof user?.first_name === 'string' ? user.first_name : ''),
      nickname,
      avatar: typeof user?.avatar === 'string' && user.avatar ? user.avatar : null,
    },
  };
}

/**
 * Vincular la app (docs/vincular-cuenta.md): rutas públicas y los únicos campos que pasan al
 * backend (que además valida cada cuerpo con su DTO).
 */
const DEVICE_LINK_PUBLIC: Record<string, { route: string; fields: string[]; session: boolean }> = {
  'auth/device-link/start': { route: '/auth/device-link/start', fields: ['identifier', 'password', 'deviceId', 'deviceName'], session: false },
  'auth/device-link/verify': { route: '/auth/device-link/verify', fields: ['challengeId', 'code', 'deviceId', 'deviceName'], session: true },
  'auth/device-login': { route: '/auth/device-login', fields: ['linkId', 'secret', 'pin'], session: true },
  'auth/device-link/revoke': { route: '/auth/device-link/revoke', fields: ['linkId', 'secret'], session: false },
  // Contraseña olvidada: código por WhatsApp (docs/activacion-de-cuentas.md), como /recuperar.
  'auth/recover-request': { route: '/auth/recover-request', fields: ['cedula'], session: false },
  'auth/recover-verify': { route: '/auth/recover-verify', fields: ['cedula', 'otp', 'newPassword'], session: false },
};

export function pickFields(body: Record<string, unknown>, fields: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of fields) {
    const value = body[field];
    if (typeof value === 'string' && value.length <= 256) out[field] = value;
  }
  return out;
}

type PanelEvent = {
  id: string; kind: string; at: string;
  amount?: number; months?: number; firstDue?: string;
  periods?: string[];
  parts?: { type: string; amount: number }[];
};
function panelEvents(events: PanelEvent[] = []) {
  return (events ?? []).slice(0, 6).map(({ id, kind, at, amount, months, firstDue, periods, parts }) => ({
    id, kind, at, amount, months, firstDue,
    periods: periods?.filter(period => /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(period)),
    parts: parts?.map(({ type, amount }) => ({ type, amount })),
  }));
}

function groupLabel(group: Group) {
  // canManage: el socio administra este grupo (docs/admin-de-grupo.md) y la app le muestra «Administrar grupo».
  return { id: group.id, name: group.name, icon: group.icon, slug: group.slug, cycleYear: group.cycle_year, memberCount: group.member_count, canManage: group.can_manage === true, loansEnabled: group.loans_enabled ?? (group.modules_config?.loans as { enabled?: boolean } | undefined)?.enabled };
}

function personalView(dashboard: Parameters<typeof buildMobilePersonalOverview>[0]) {
  return {
    ...dashboard,
    statement_view: buildMobilePersonalStatement(Array.isArray(dashboard.transactions) ? dashboard.transactions : []),
    overview_view: buildMobilePersonalOverview(dashboard, ecuadorToday()),
    soma_fund_view: dashboard.profile?.can_view_soma_fund ? buildMobileSomaFund(dashboard) : undefined,
    account_view: buildMobileAccountStatement(dashboard),
    flows_view: buildMobileFlows(Array.isArray(dashboard.transactions) ? dashboard.transactions : []),
    cash_view: buildMobileCash(dashboard),
  };
}

// Every protected call is verified by Nest's JWT and single-session guards.
// Token claims only choose a route; they never grant access in this gateway.
export async function mobileGateway(request: Request, parts: string[]): Promise<Response> {
  const path = parts.join('/');
  // Solo se valida la respuesta final, después de autorizar y consultar los saldos actuales.
  const conditional = request.method === 'GET' && request.headers.get('x-soma-revalidate') === '1'
    && /^(?:groups|member\/panel|member\/groups\/[^/]+|personal|manage\/receipts|manage\/groups\/[^/]+\/(?:cash|members\/[^/]+|reports\/summary|portfolio\/(?:list|requests)))$/.test(path);
  const json = (body: unknown, status = 200, version?: object) => {
    if (!conditional || status !== 200) {
      return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    }
    const text = JSON.stringify(body);
    const tag = `W/"${createHash('sha256').update(version ? JSON.stringify(version) : text).digest('base64url')}"`;
    const headers = { 'Cache-Control': 'private, no-store', ETag: tag, 'Content-Type': 'application/json' };
    return request.headers.get('if-none-match') === tag
      ? new Response(null, { status: 304, headers })
      : new Response(text, { headers });
  };
  const token = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(request.headers.get('authorization') || '')?.[1];
  async function upstream(route: string, options: RequestInit = {}, publicRoute = false) {
    const response = await backendFetch(route, { ...options, signal: AbortSignal.timeout(15000) }, publicRoute ? '' : token);
    const data = await response.json();
    if (!response.ok) throw new UpstreamError(response.status, data);
    return data;
  }
  async function interestProjection(root: string, query: URLSearchParams) {
    const months = query.get('months') ?? '12';
    const deposit = query.get('monthlyDeposit') ?? '0';
    if (!['6', '12', '24'].includes(months) || !/^\d{1,10}(\.\d{1,2})?$/.test(deposit)) {
      return json({ message: 'Revisa el plazo y el aporte mensual.' }, 400);
    }
    return json(await upstream(root + '/interest/projection?months=' + months + '&monthlyDeposit=' + deposit));
  }
  try {
    if (request.method === 'POST' && path === 'auth/login') {
      let body: { identifier?: unknown; password?: unknown };
      try {
        body = ((await readJsonLimited(request)) ?? {}) as typeof body;
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (typeof body.identifier !== 'string' || typeof body.password !== 'string' || !body.identifier.trim() || !body.password || body.identifier.length > 100 || body.password.length > 256) {
        return json({ message: 'Ingresa tu identificación y contraseña.' }, 400);
      }
      const data = await upstream('/auth/login', { method: 'POST', body: JSON.stringify({ identifier: body.identifier.trim(), password: body.password }) }, true);
      return json(appSession(data));
    }
    if (request.method === 'POST' && DEVICE_LINK_PUBLIC[path]) {
      const target = DEVICE_LINK_PUBLIC[path];
      let body: unknown;
      try {
        body = (await readJsonLimited(request)) ?? {};
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Solicitud inválida.' }, 400);
      const data = await upstream(target.route, { method: 'POST', body: JSON.stringify(pickFields(body as Record<string, unknown>, target.fields)) }, true);
      if (!target.session) return json(data);
      return json({ ...appSession(data), ...(data.link ? { link: { id: data.link.id, secret: data.link.secret } } : {}) });
    }
    // Nuevo acceso (docs/activacion-de-cuentas.md): la primera vez la contraseña es la cédula y
    // el login responde ACTIVATION_REQUIRED; la app pide aquí la contraseña nueva y vuelve a entrar.
    if (request.method === 'POST' && path === 'auth/change-password') {
      let body: { cedula?: unknown; currentPassword?: unknown; newPassword?: unknown };
      try {
        body = ((await readJsonLimited(request)) ?? {}) as typeof body;
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      const { cedula, currentPassword, newPassword } = body;
      if (typeof cedula !== 'string' || typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !/^\d{10}$/.test(cedula) || !currentPassword || currentPassword.length > 200 || newPassword.length < 8 || newPassword.length > 200) {
        return json({ message: 'Revisa tu cédula y tu contraseña nueva (mínimo 8 caracteres).' }, 400);
      }
      return json(await upstream('/auth/change-password', { method: 'POST', body: JSON.stringify({ cedula, currentPassword, newPassword }) }, true));
    }
    if (!token) return json({ message: 'Inicia sesión para continuar.' }, 401);
    await upstream('/auth/session');
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const managed = parts[0] === 'manage' && parts[1] === 'business';
    if (managed || parts[0] === 'business') {
      if (claims.role !== (managed ? 'admin' : 'user')) return json({ message: 'Acceso no permitido.' }, 403);
      if (managed && parts.length === 2 && request.method === 'GET') {
        const rows: (Member & { shop: string | null; access: string })[] = await upstream('/businesses/admin');
        return json(rows.map(row => ({
          id: row.id, name: formatMemberName(row), shop: row.shop,
          web: row.access === 'web' || row.access === 'legacy',
        })).sort((a,b) => a.name.localeCompare(b.name, 'es')));
      }
      if (managed && !UUID.test(parts[2] ?? '')) return json({ message: 'Titular inválido.' }, 400);
      const base = managed ? '/businesses/admin/' + parts[2] : '/businesses/me';
      const segments = managed ? ['business', ...parts.slice(3)] : parts;
      const path = segments.join('/');
      const product = segments.length === 4 && segments[1] === 'products' && UUID.test(segments[2]);
      const photo = segments[3] === 'photo' || segments[3] === 'thumbnail';
      const recipeDetail = segments[1] === 'recipes' && UUID.test(segments[2]) && (
        (segments.length === 4 && (photo || segments[3] === 'cost')) ||
        (segments.length === 5 && segments[3] === 'cost' && /^(?:[1-9]\d{0,3}|10000)$/.test(segments[4]))
      );
      const route = base + path.slice('business'.length);
      if (request.method === 'GET' && (path === 'business' || path === 'business/summary' || path === 'business/catalog' || (segments[1] === 'quotes' && UUID.test(segments[2]) && (segments.length === 3 || (segments.length === 4 && photo))) || /^business\/insights\/20\d{2}-(0[1-9]|1[0-2])$/.test(path) || (product && photo) || recipeDetail)) {
        return json(await upstream(route));
      }
      if (request.method !== 'POST' || !(/^business(?:\/(?:cost-defaults|invoice-read|invoice|offers|recipes|recipes\/preview|products|quotes|customers|orders|status|collections|payment-due|reschedule|supplier|contact|supply|receive|minimum|options|amend|recount|identity|stock-batch|counter-cart|counter-sale|opening|purchase|discard|preview|produce|finish|catalog|catalog-image|catalog-media|catalog-offer|catalog-stats|review|sale-preview|sale-book|sale-payment|sale-receipt|sale-status|link-expense|cash))?$/.test(path) || (product && segments[3] === 'link'))) {
        return json({ message: 'Operación no disponible.' }, 404);
      }
      try {
        const body = await readJsonLimited(request, path === "business/invoice-read" ? 8 * API_BODY_LIMIT : API_BODY_LIMIT);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Solicitud inválida.' }, 400);
        if (managed && ['owner','ownerId','owner_id','userId','user_id','businessId','business_id'].some(key => key in body))
          return json({ message: 'El titular se elige en Negocios.' }, 400);
        return json(await upstream(route, { method: 'POST', body: JSON.stringify(body) }));
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (parts[0] === 'manage' && parts[1] === 'personal') {
      if (claims.role !== 'admin') return json({ message: 'Solo para administración de SOMA.' }, 403);
      const base = '/personal-management';
      const method = request.method;
      if (parts.length === 2 && method === 'GET') {
        const rows: (Member & { balance: string; opening_balance_date: string })[] = await upstream(base);
        return json(rows.map(p => ({
          id: p.id, name: formatMemberName(p), balance: Number(p.balance), since: p.opening_balance_date.slice(0, 10),
        })).sort((a,b) => a.name.localeCompare(b.name, 'es')));
      }
      const owner = parts[2];
      if (!owner || !UUID.test(owner)) return json({ message: 'Cuenta no válida.' }, 400);
      const root = base + '/' + owner;
      const action = parts.slice(3);
      const suffix = action.join('/');
      if (method === 'GET') {
        const query = new URL(request.url).searchParams;
        if (!action.length) {
          const month = query.get('month');
          if (month !== null && !/^\d{4}-(0[1-9]|1[012])$/.test(month)) return json({ message: 'Mes inválido.' }, 400);
          const dashboard = await upstream(root + (month ? '?month=' + month : ''));
          if (dashboard.profile?.user_id !== owner || (month && dashboard.month !== month)) {
            return json({ message: 'La cuenta o el mes no coinciden.' }, 409);
          }
          return json({ ...personalView(dashboard), ownerName: formatMemberName(dashboard.profile) });
        }
        if (suffix === 'groups') return json(await upstream(root + '/groups'));
        if (suffix === 'interest/projection') return await interestProjection(root, query);
      }
      let route = personalWriteRoute(method, action)?.replace('/personal-management/me/', root + '/');
      if (method === 'POST' && suffix === 'interest/holidays') route = base + '/interest/holidays';
      if (method === 'DELETE' && /^interest\/holidays\/\d{4}-\d{2}-\d{2}$/.test(suffix)) route = base + '/' + suffix;
      if (!route) return json({ message: 'Operación no disponible.' }, 404);
      let body: unknown;
      try {
        body = await readJsonLimited(request);
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body) || 'userId' in body || 'user_id' in body) {
        return json({ message: 'Datos no válidos.' }, 400);
      }
      return json(await upstream(route, { method, body: JSON.stringify(body) }));
    }
    if (parts.length === 2 && parts[0] === 'manage' && parts[1] === 'clock') {
      if (claims.role !== 'admin') return json({ message: 'Solo para administración de SOMA.' }, 403);
      if (request.method === 'GET') return json(await upstream('/time', { cache: 'no-store' }));
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 405);
      try {
        const body = await readJsonLimited(request, 512) as Record<string, unknown> | null;
        const target = body?.targetDate;
        if (!Number.isSafeInteger(body?.expectedOffset) || typeof body?.expectedSimulated !== 'boolean' ||
          (target !== null && (typeof target !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(target) ||
            !Number.isFinite(Date.parse(target)) || new Date(target).toISOString() !== target))) {
          return json({ message: 'Revisa la fecha y la hora.' }, 400);
        }
        return json(await upstream('/time', { method: 'POST', body: JSON.stringify({
          targetDate: target, expectedOffset: body.expectedOffset, expectedSimulated: body.expectedSimulated,
        }) }));
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (parts.length === 5 && parts[0] === 'manage' && parts[1] === 'groups' &&
        /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && parts[3] === 'closing') {
      const action = parts[4];
      if (request.method === 'POST' && action === 'proof') {
        const body = await readJsonLimited(request, 512) as { payoutId?: string };
        if (!body?.payoutId || !UUID.test(body.payoutId)) return json({message:'Comprobante inválido.'},400);
        const group: Group = await upstream('/groups/' + parts[2]);
        const response = await backendFetch('/charges/group/'+group.id+'/closeout/'+group.cycle_year+'/payouts/'+body.payoutId+'/proof', {signal:AbortSignal.timeout(15000)}, token);
        const mime = response.headers.get('content-type')?.split(';')[0];
        if (!response.ok || !mime || !['image/png','image/jpeg','application/pdf'].includes(mime)) return json({message:'No se pudo abrir el comprobante.'},404);
        return json({mime,content:Buffer.from(await response.arrayBuffer()).toString('base64')});
      }
      if (request.method !== 'POST' || !closingActions.includes(action)) return json({message:'Opción no disponible.'},405);
      try {
        const input = await readJsonLimited(request, action === 'payout' ? 7100000 : 131072);
        if (!input || typeof input !== 'object' || Array.isArray(input)) return json({message:'Datos inválidos.'},400);
        const group: Group = await upstream('/groups/' + parts[2]);
        const result = await mobileClosing(group, action, input as Record<string,unknown>, upstream, claims.role === 'admin');
        return json(result.data,result.status);
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (parts[0] === 'manage' && parts[1] === 'directory' && parts.length === 3) {
      const action = parts[2];
      if (claims.role !== 'admin') return json({ message: 'Solo para administración de SOMA.' }, 403);
      if (!(request.method === 'GET' && directoryReads.includes(action)) &&
          !(request.method === 'POST' && directoryWrites.includes(action))) return json({ message: 'Opción no disponible.' }, 405);
      try {
        const body = request.method === 'GET' ? {} : await readJsonLimited(request, 131072);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Datos inválidos.' }, 400);
        const result = await mobileDirectory(action, body as Record<string, unknown>, upstream, claims.role === 'admin');
        return json(result.data, result.status);
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (parts[0] === 'manage' && parts[1] === 'services') {
      if (claims.role !== 'admin') return json({ message: 'Solo para la administración de SOMA.' }, 403);
      if (request.method === 'GET') {
        if (path === 'manage/services') return json(mobileServices(await upstream('/subscriptions')));
        if (parts.length === 4 && parts[2] === 'proof' && UUID.test(parts[3])) {
          return json(await upstream('/subscriptions/proof/' + parts[3]));
        }
      }
      if (request.method === 'POST' && ['manage/services', 'manage/services/review', 'manage/services/plan', 'manage/services/instructions'].includes(path)) {
        try {
          const body = await readJsonLimited(request, API_BODY_LIMIT);
          return json(await upstream('/subscriptions' + path.slice('manage/services'.length),
            { method: 'POST', body: JSON.stringify(body) }));
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
      }
      return json({ message: 'Operación no disponible.' }, 404);
    }
    if (path === 'notifications/security') {
      if (request.method !== 'GET') return json({ message: 'Solo lectura.' }, 405);
      return json(await upstream('/events/security'));
    }
    if (path === 'manage/inbox') {
      if (claims.role !== 'admin') return json({ message: 'Solo para administración de SOMA.' }, 403);
      if (request.method !== 'GET') return json({ message: 'Solo lectura.' }, 405);
      return json(await upstream('/events/inbox'));
    }
    if (path === 'notifications/device') {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 405);
      try {
        const body = await readJsonLimited(request, 8192);
        return json(await upstream('/events/device', { method: 'POST', body: JSON.stringify(body) }));
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (path === 'renewals') {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      if (request.method === 'GET') return json(await upstream('/subscriptions/me'));
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 404);
      try {
        const body = await readJsonLimited(request, API_BODY_LIMIT);
        return json(await upstream('/subscriptions/me', { method: 'POST', body: JSON.stringify(body) }));
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (parts[0] === 'workspaces') {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      const shop = parts.length === 3 && UUID.test(parts[1]);
      const route = '/businesses/' + path;
      if (request.method === 'GET' && (path === 'workspaces/inbox' ||
          (shop && ['orders', 'production', 'team', 'invitations'].includes(parts[2])))) {
        return json(await upstream(route));
      }
      if (request.method !== 'POST' || !(path === 'workspaces/reply' ||
          (shop && ['team', 'invitations', 'cancel'].includes(parts[2])))) {
        return json({ message: 'Operación no disponible.' }, 404);
      }
      try {
        const body = await readJsonLimited(request, 2048);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Solicitud inválida.' }, 400);
        return json(await upstream(route, { method: 'POST', body: JSON.stringify(body) }));
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
    }
    if (parts.length === 3 && ['member', 'manage'].includes(parts[0]) && parts[1] === 'loan-changes' && UUID.test(parts[2])) {
      const target = `/loan-changes/${parts[0]}/${parts[2]}`;
      if (request.method === 'GET') return json(await upstream(target));
      if (request.method !== 'POST') return json({ message: 'Método inválido.' }, 405);
      let body: unknown;
      try {
        body = await readJsonLimited(request);
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Solicitud inválida.' }, 400);
      const allowed = parts[0] === 'member' ? ['months', 'total', 'interest', 'waived'] : ['id', 'action', 'received'];
      const fields = Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key)));
      return json(await upstream(target, { method: 'POST', body: JSON.stringify(fields) }));
    }
    if (request.method === 'GET' && path === 'auth/session') return json({ active: true });
    if (request.method === 'POST' && path === 'auth/logout') return json(await upstream('/auth/logout', { method: 'POST' }));
    // Elegir huella, PIN o nada para el celular recién vinculado (con la sesión abierta).
    if (request.method === 'POST' && path === 'auth/device-link/unlock') {
      let body: unknown;
      try {
        body = (await readJsonLimited(request)) ?? {};
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Solicitud inválida.' }, 400);
      const fields = pickFields(body as Record<string, unknown>, ['linkId', 'secret', 'method', 'pin']);
      return json(await upstream('/auth/device-link/unlock', { method: 'POST', body: JSON.stringify(fields) }));
    }
    if (parts[0] === 'member' && (parts[1] === 'requests' || parts[1] === 'receipts')) {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      const id = parts[2] ?? '';
      if (!UUID.test(id) || !['GET', 'POST'].includes(request.method)) return json({ message: 'Ruta no válida.' }, 400);
      const receipt = parts[1] === 'receipts';
      const post = request.method === 'POST';
      const action = parts[3];
      if (parts.length !== 3 && !(parts.length === 4 && !receipt && post && ['cancel', 'preview', 'impact'].includes(action))) {
        return json({ message: 'Operación no disponible.' }, 404);
      }
      let body: Record<string, unknown> = {};
      if (post) {
        try {
          const raw = await readJsonLimited(request, receipt ? 8 * 1024 * 1024 : 4096);
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return json({ message: 'Datos inválidos.' }, 400);
          body = raw as Record<string, unknown>;
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
      }
      if (receipt) {
        const requested = new URL(request.url).searchParams.getAll('receipt');
        if (requested.length && (post || requested.length !== 1 || !UUID.test(requested[0]))) {
          return json({ message: 'Comprobante no válido.' }, 400);
        }
        const suffix = requested.length ? '?receipt=' + requested[0] : '';
        return json(await upstream('/member-receipts/' + id + suffix, post
          ? { method: 'POST', body: JSON.stringify({ imageBase64: body.imageBase64 }) } : {}));
      }
      if (action === 'cancel') return json(await upstream('/loan-requests/' + id + '/cancel', { method: 'POST' }));
      const proposed = body.proposal;
      let offeredInterest: number | undefined;
      if (post && proposed !== undefined) {
        const { expiresAt, interest, monthly } = (proposed ?? {}) as Record<string, unknown>;
        const current = await upstream(`/loan-suggestions/mine/group/${id}`);
        const m = current.member;
        if (!current.available || !m || m.excluded || !expiresAt || m.offer?.expiresAt !== expiresAt ||
            typeof interest !== 'number' || !m.options?.some((o: Record<string, number>) =>
              o.amount === body.amount && o.termMonths === body.termMonths && o.interest === interest && o.monthly === monthly)) {
          return json({ message: 'La propuesta cambió o venció. Vuelve a consultar las propuestas.' }, 409);
        }
        offeredInterest = interest;
      }
      const createRequest = async () => {
        const { amount, termMonths, reason } = body;
        if (typeof amount !== 'number' || typeof termMonths !== 'number') {
          return json({ message: 'Revisa el monto y el plazo.' }, 400);
        }
        if (reason !== undefined && (typeof reason !== 'string' || reason.trim().length > 500)) {
          return json({ message: 'El motivo debe tener como máximo 500 caracteres.' }, 400);
        }
        const payload = loanRequestPayload({ groupId: id, amount, termMonths, reason });
        return json(await upstream('/loan-requests', { method: 'POST', body: JSON.stringify(payload) }));
      };
      if (post && !action && proposed === undefined) return await createRequest();
      const info: MemberLoanRequests = await upstream('/loan-requests/mine/group/' + id);
      if (!post) return json({ eligibility: info.eligibility, requests: info.requests.map(r => ({
        id: r.id, amount: r.amount, term: r.term_months, rate: r.interest_rate, date: r.created_at,
        pending: r.status === 'pending', status: r.status, ...memberStatusView(r),
        approved: r.status === 'approved' && r.loan_id ? {
          amount: r.approved_amount ?? r.amount, term: r.approved_term_months ?? r.term_months, rate: r.approved_rate,
        } : undefined,
      })) });
      const { amount, termMonths } = body;
      const e = info.eligibility;
      if (!e.canRequest || typeof amount !== 'number' || !Number.isFinite(amount) || amount < e.minAmount ||
          (e.maxAmount > 0 && amount > e.maxAmount) || Number(amount.toFixed(2)) !== amount ||
          typeof termMonths !== 'number' || !Number.isInteger(termMonths) || termMonths < 1 || termMonths > e.maxTerm) {
        return json({ message: e.reason || 'Revisa el monto y el plazo.' }, 400);
      }
      const [year, month] = e.firstPeriod.split('-').map(Number);
      const schedule = buildLoanSchedule({ amount, termMonths, ratePercent: e.interestRate, from: new Date(year, month - 2, 15) });
      if (offeredInterest !== undefined && schedule.totalInterest !== offeredInterest) {
        return json({ message: 'El costo del préstamo cambió. Revisa las condiciones actuales.' }, 409);
      }
      if (!action) return await createRequest();
      if (action === 'impact') {
        const { impact } = await upstream('/loan-suggestions/mine/closing/' + id + '/preview', {
          method: 'POST', body: JSON.stringify({ amount, termMonths }),
        });
        return json(impact && schedule.totalInterest === impact.cost
          ? { difference: impact.difference, cost: impact.cost } : null);
      }
      const paymentDay = e.paymentDay ?? 15;
      if (!Number.isInteger(paymentDay) || paymentDay < 1 || paymentDay > 31) {
        return json({ message: 'La administración debe revisar el día de pago del grupo.' }, 400);
      }
      return json({ ...schedule, rate: e.interestRate, rows: schedule.rows.map(row => {
        const [y, m] = row.period.split('-').map(Number);
        const day = Math.min(paymentDay, new Date(Date.UTC(y, m, 0)).getUTCDate());
        return { ...row, dueDay: row.period + '-' + String(day).padStart(2, '0') };
      }) });
    }
    // «Mis finanzas» desde la app (docs/app-nativa.md): las mismas escrituras que la web del
    // socio (/api/user/personal), solo las de la lista y siempre sobre la gestión del propio
    // socio (`me`, que el backend resuelve con la sesión). El backend valida cada cuerpo.
    if (request.method !== 'GET' && parts[0] === 'personal') {
      const route = personalWriteRoute(request.method, parts.slice(1));
      if (!route) return json({ message: 'Operación no disponible.' }, 404);
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      let body: unknown;
      try {
        body = (await readJsonLimited(request)) ?? {};
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Datos no válidos.' }, 400);
      return json(await upstream(route, { method: request.method, body: JSON.stringify(body) }));
    }
    // Perfil del socio (docs/perfil.md): las mismas rutas que /api/user/profile, solo las de la
    // lista y siempre sobre el propio socio (`me`, que el backend resuelve con la sesión).
    if (parts[0] === 'profile') {
      const route = backendProfilePath(parts.slice(1), request.method);
      if (!route) return json({ message: 'Operación no disponible.' }, 404);
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      if (request.method === 'GET' || request.method === 'DELETE') return json(withMobileProfileView(await upstream(route, { method: request.method })));
      let body: unknown;
      try {
        body = (await readJsonLimited(request)) ?? {};
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Datos no válidos.' }, 400);
      return json(withMobileProfileView(await upstream(route, { method: request.method, body: JSON.stringify(body) })));
    }
    // Comprobantes de WhatsApp nativos (docs/app-nativa.md → «Comprobantes nativos»): solo el
    // administrador de SOMA, como «Revisar Pagos» (el backend también lo exige).
    if (parts.length === 8 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'members'
        && parts[5] === 'history' && ['preview', 'confirm'].includes(parts[7])
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && UUID.test(parts[4]) && UUID.test(parts[6])) {
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 405);
      const confirm = parts[7] === 'confirm';
      let body: { reason?: unknown; revision?: unknown };
      try {
        body = (await readJsonLimited(request, 4096) ?? {}) as typeof body;
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (confirm && (reason.length < 5 || reason.length > 300 || typeof body.revision !== 'string'
          || !/^[a-f0-9]{64}$/.test(body.revision))) return json({ message: 'Revisa el motivo y la vista previa.' }, 400);
      const group: Group = await upstream('/groups/' + parts[2]);
      if (!group.members?.some(m => m.id === parts[4])) return json({ message: 'El socio no pertenece al grupo.' }, 404);
      const result = await upstream(`/charges/group/${encodeURIComponent(group.id)}/member/${parts[4]}/reversal/${parts[6]}/${parts[7]}`,
        { method: 'POST', body: JSON.stringify(confirm ? { reason, revision: body.revision } : {}) });
      if (confirm) return json({ success: result.success === true });
      const names = new Map(group.members.map(m => [m.id, formatMemberName(m)]));
      type Line = { id: string; userId: string; type: string; part: number; period: string;
        amount: number; fine: number; before: number; after: number };
      const people = new Map<string, Line[]>();
      for (const line of result.lines as Line[]) {
        const items = people.get(line.userId) ?? [];
        items.push(line);
        people.set(line.userId, items);
      }
      return json({ total: result.total, revision: result.revision, people: Array.from(people, ([id, lines]) => ({
        name: names.get(id) || 'Socio fuera del listado',
        amount: fromCents(lines.reduce((n, line) => n + toCents(line.amount), 0)),
        lines: lines.map(line => ({ id: line.id, type: line.type, label: historyConcept(line), period: line.period,
          amount: line.amount, fine: line.fine, before: line.before, after: line.after })),
      })) });
    }
    if (parts[0] === 'manage' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])
        && parts[3] === 'payouts') {
      const action = parts[4];
      const admin = claims.role === 'admin';
      if (request.method !== 'GET' && !admin) return json({ message: 'Solo para administración de SOMA.' }, 403);
      if (!(request.method === 'GET' && parts.length === 4) &&
          !(request.method === 'POST' && parts.length === 5 && ['config', 'run', 'reverse'].includes(action)))
        return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + parts[2]);
      const base = '/charges/group/' + encodeURIComponent(group.id) + '/admin-fee-payouts';
      const data: AdminFeePayoutOverview & { dueRevision: string; pending: {period:string; total:number}[] } = await upstream(base);
      const { config, recipients, payouts, cycleYear, dueRevision, pending } = data;
      if (!dueRevision || !pending) return json({ message: 'Actualiza el servicio de entregas.' }, 503);
      const revision = createHash('sha256').update(JSON.stringify([config, cycleYear, dueRevision, pending,
        payouts.map(p => [p.id, p.reversedAt]), recipients])).digest('hex');
      const recipient = recipients.find(r => r.userId === config.recipientUserId);
      if (!action) return json({
        enabled: config.enabled, recipient: recipient?.fullName ?? null, since: config.since,
        year: cycleYear, today: data.today, next: nextCutDay(data.nextCutAfter), delivered: deliveredTotal(payouts),
        ...(admin ? { revision, pending, recipients, recipientId: config.recipientUserId,
          initial: config.since || defaultSince(cycleYear, data.today) } : {}),
        payouts: payouts.map(p => ({
          id: p.id, period: p.period, paidOn: p.paidOn, recipient: p.recipientName, total: p.total,
          reversed: Boolean(p.reversedAt), reason: p.reverseReason, outstanding: payoutOutstanding(p).amount,
          segments: payoutSegments(p),
          items: p.items.map(i => ({ name: i.fullName, amount: i.amount, paid: i.paidBefore,
            fee: i.fromFee, agasajo: i.fromAgasajo, fund: i.fromFund, outstanding: i.outstanding })),
        })),
      });
      let raw: unknown;
      try {
        raw = await readJsonLimited(request, 4096);
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      const input = raw as Record<string, unknown>;
      if (input?.revision !== revision) return json({message: 'Actualiza las entregas y vuelve a revisar los datos.'}, 409);
      if (action === 'config') {
        const body = adminFeePayoutConfigBody(input);
        if (typeof input.enabled !== 'boolean' || !cycleMonths(cycleYear).some(m => m.value === body.since)
            || (body.enabled && !recipients.some(r => r.userId === body.recipientUserId)))
          return json({message: 'Revisa la cuenta y el mes de inicio.'}, 400);
        await upstream(base + '/config', { method: 'PUT', body: JSON.stringify(body) });
      } else if (action === 'run') {
        if (!config.enabled || !recipient || !config.since || !pending.some(p => p.period >= config.since!))
          return json({message: 'No hay entregas disponibles. Revisa la configuración.'}, 409);
        const result: {total:number}[] = await upstream(base + '/run', { method: 'POST',
          headers: { 'x-payout-revision': dueRevision }, body: '{}' });
        return json({ total: fromCents(result.reduce((sum, p) => sum + toCents(p.total), 0)) });
      } else {
        const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
        const target = payouts.find(p => p.id === input.id && !p.reversedAt);
        if (!target || reason.length < 5 || reason.length > 500)
          return json({message: 'Revisa la entrega y el motivo.'}, 400);
        await upstream(base + '/' + encodeURIComponent(target.id) + '/reverse', {method: 'POST', body: JSON.stringify({reason})});
      }
      return json({success: true});
    }
    if (parts[0] === 'manage' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])
        && parts[3] === 'cycle' && parts.length === 5) {
      const action = parts[4];
      const balances = ['fees', 'admin'].includes(action);
      if (!balances && claims.role !== 'admin') return json({ message: 'Solo para administración de SOMA.' }, 403);
      if (!(request.method === 'GET' && (balances || action === 'editor')) &&
          !(request.method === 'POST' && ['preview', 'confirm', 'adjust-preview', 'adjust-confirm'].includes(action)))
        return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + parts[2]);
      const id = encodeURIComponent(group.id);
      if (action === 'adjust-preview' || action === 'adjust-confirm') {
        let input: unknown;
        try {
          input = await readJsonLimited(request, 4096);
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
        if (!input || typeof input !== 'object' || Array.isArray(input))
          return json({ message: 'Revisa los cargos seleccionados.' }, 400);
        const step = action === 'adjust-confirm' ? 'confirm' : 'preview';
        return json(await upstream('/charges/group/' + id + '/cycle-adjustment/' + step,
          { method: 'POST', body: JSON.stringify(input) }));
      }
      const charges = await upstream('/charges/group/' + id);
      if (balances) return json(cycleBalances(group, charges, new Date((await upstream('/time')).systemTime), action === 'admin'));
      if (action === 'editor') return json(cycleEditor(group, charges));
      let body: { plan?: unknown; version?: string; revision?: string };
      try {
        body = (await readJsonLimited(request, 256 * 1024) ?? {}) as typeof body;
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      const result = reviewCycle(group, charges, body.plan);
      if (!result || result.version !== body.version) return json({ message: 'Actualiza los socios y los conceptos habilitados en el grupo.' }, 409);
      if (action === 'preview') return json(result.preview);
      if (!result.preview.fresh || result.preview.revision !== body.revision)
        return json({ message: 'Los cargos o las condiciones cambiaron. Revisa la selección de nuevo.' }, 409);
      const saved = await upstream('/groups/' + id + '/cycle-charges', { method: 'POST', body: JSON.stringify(result.payload) });
      return json({ created: saved.created, existing: saved.existing, inactive: saved.inactive });
    }
    if (request.method === 'GET' && parts[0] === 'manage' && parts[1] === 'groups'
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) &&
        ((parts.length === 4 && ['tools', 'vouchers'].includes(parts[3])) || (parts.length === 5 && ['events', 'vouchers'].includes(parts[3])))) {
      const group: Group & { capital_books?: boolean } = await upstream('/groups/' + parts[2]);
      if (parts[3] === 'vouchers') {
        const month = parts[4];
        if (month !== undefined && (!/^(0[1-9]|1[0-2])$/.test(month) || !Number.isInteger(Number(group.cycle_year))))
          return json({ message: 'Mes de recepción no válido.' }, 400);
        const filter = month ? '?period=' + Number(group.cycle_year) + '-' + month : '';
        const rows = await upstream('/charges/group/' + encodeURIComponent(group.id) + '/vouchers' + filter);
        return json(mobileVouchers(group.id, rows));
      }
      const year = Number(group.cycle_year);
      if (parts[3] === 'events') {
        const period = parts[4];
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || Number(period.slice(0, 4)) !== year)
          return json({ message: 'Mes fuera del ciclo del grupo.' }, 400);
        return json(await upstream('/events/group/' + encodeURIComponent(group.id) + '?period=' + period));
      }
      const today = ecuadorDay((await upstream('/time')).systemTime);
      const month = today.slice(0, 7);
      return json({
        period: month < year + '-01' ? year + '-01' : month > year + '-12' ? year + '-12' : month,
        allowed: cashToolAccess(group.modules_config as Parameters<typeof cashToolAccess>[0], claims.role === 'admin', group.capital_books === true),
      });
    }
    if (parts.length === 6 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'payment'
        && ['deposit', 'operations'].includes(parts[5]) && UUID.test(parts[4]) && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])) {
      if (request.method !== 'POST' && !(parts[5] === 'operations' && request.method === 'GET'))
        return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + parts[2]);
      const member = parts[4];
      if (!group.members?.some(m => m.id === member)) return json({ message: 'Socio no encontrado.' }, 404);
      const id = encodeURIComponent(group.id);
      let body: Record<string, unknown> = {};
      if (request.method === 'POST') {
        try {
          const input = await readJsonLimited(request, 4096);
          if (!input || typeof input !== 'object' || Array.isArray(input)) return json({ message:'Solicitud inválida.' },400);
          body = input as Record<string, unknown>;
        } catch (e) {
          const response = bodyErrorResponse(e);
          if (response) return json(await response.json(), response.status);
          throw e;
        }
      }
      if (parts[5] === 'deposit') {
        const list = await upstream('/receipt-review/pending-for-member/' + id + '/' + member);
        const payload = receiptDeposit(group, member, list, body);
        if (!payload) return json({ message:'Revisa el monto, la fecha y el estado del comprobante.' },409);
        const route = body.kind === 'extra' ? '/extra-savings/group/' + id + '/deposits' : '/charges/group/' + id + '/voluntary-savings';
        const saved = await upstream(route, { method:'POST', body:JSON.stringify(payload) });
        return json({ voucherId:saved.voucherId, surplus:saved.surplus });
      }
      const base = '/charges/group/' + id + '/member/' + member + '/actions';
      const actions = savingsActions(group, await upstream(base));
      if (request.method === 'GET') return json({ actions, notify:claims.role === 'admin' });
      const action = actions.find(a => !a.undone && a.id === body.id && UUID.test(a.id));
      if (!action) return json({ message:'El pago ya no está disponible.' },409);
      if (body.kind === 'notify' && claims.role === 'admin') {
        const sent = await upstream('/charges/actions/' + action.id + '/notify-savings-payment', {method:'POST'});
        return json({ queued:sent.queued });
      }
      if (body.kind !== 'undo') return json({ message:'Operación no permitida.' },403);
      await upstream(base + '/' + action.id + '/undo', {method:'POST'});
      return json({ undone:true });
    }
    if (parts.length === 7 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'payment'
        && parts[5] === 'check' && UUID.test(parts[6]) && UUID.test(parts[4]) && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])) {
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + parts[2]);
      if (!group.members?.some(m => m.id === parts[4])) return json({ message: 'Socio no encontrado.' }, 404);
      const result = await upstream(`/charges/group/${encodeURIComponent(group.id)}/member/${parts[4]}/payment-attempt/${parts[6]}/check`,
        { method: 'POST', body: '{}' });
      return json({ status: result.status, voucherId: result.voucherId, total: result.total });
    }
    if (parts.length === 7 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'payment'
        && parts[5] === 'savings' && ['preview', 'confirm'].includes(parts[6])
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && UUID.test(parts[4])) {
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 405);
      let input: { source?: unknown; ids?: unknown; revision?: unknown };
      try {
        input = (await readJsonLimited(request, 32768) ?? {}) as typeof input;
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      const preview = parts[6] === 'preview';
      const { source, ids, revision } = input;
      if (typeof source !== 'string' || !UUID.test(source) || !Array.isArray(ids) || !ids.length
          || !ids.every(id => typeof id === 'string' && UUID.test(id)) || new Set(ids).size !== ids.length
          || (!preview && (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)))) {
        return json({ message: 'Revisa el ahorro y los cargos seleccionados.' }, 400);
      }
      const group: Group = await upstream('/groups/' + parts[2]);
      if (![parts[4], source].every(id => group.members?.some(m => m.id === id))) {
        return json({ message: 'Ambas personas deben pertenecer al grupo.' }, 403);
      }
      const result = await upstream(`/charges/group/${encodeURIComponent(group.id)}/member/${parts[4]}/pay-with-savings`, {
        method: 'POST',
        body: JSON.stringify({ sourceUserId: source, chargeIds: ids, preview, expectedRevision: preview ? undefined : revision }),
      });
      if (preview) {
        if (!result.preview || !result.revision || !Array.isArray(result.paid)) return json({ message: 'No se pudo calcular el reparto.' }, 409);
        return json({ available: result.available, debt: result.debt, applied: result.applied,
          remaining: fromCents(toCents(result.debt) - toCents(result.applied)),
          after: fromCents(toCents(result.available) - toCents(result.applied)),
          paid: result.paid, revision: result.revision });
      }
      if (result.preview !== false || !result.actionId || !(result.applied > 0)) {
        return json({ message: 'Consulta el historial antes de volver a intentarlo.' }, 502);
      }
      return json({ done: true, applied: result.applied });
    }
    if (parts.length === 6 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'payment'
        && parts[5] === 'ocr' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && UUID.test(parts[4])) {
      if (request.method !== 'POST') return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + parts[2]);
      if (!group.members?.some(m => m.id === parts[4])) return json({ message: 'Socio no encontrado.' }, 404);
      // This endpoint checks the group administrator permission in Nest, including for new photos.
      const receipts: PaymentReceipt[] = await upstream('/receipt-review/pending-for-member/' + encodeURIComponent(group.id) + '/' + parts[4]);
      let input: { imageBase64?: unknown; intakeId?: unknown };
      try {
        input = (await readJsonLimited(request, 8 * 1024 * 1024) ?? {}) as typeof input;
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      let image = input.imageBase64;
      const intake = input.intakeId;
      if (intake !== undefined) {
        if (image !== undefined || typeof intake !== 'string' || !UUID.test(intake)
            || !receipts.some(r => r.intakeId === intake && r.parsed.amount == null)) {
          return json({ message: 'Revisa el comprobante pendiente.' }, 409);
        }
        const response = await backendFetch('/receipt-review/' + intake + '/image', { signal: AbortSignal.timeout(5000) }, token);
        if (!response.ok) return json({ message: 'Imagen no disponible.' }, response.status);
        if (Number(response.headers.get('content-length')) > 5242880) return json({ cents: null });
        image = Buffer.from(await response.arrayBuffer()).toString('base64');
      }
      const { paymentPhoto } = await import('./mobilePaymentPhoto');
      const photo = await paymentPhoto(image);
      if (!photo) return json({ message: 'Revisa el formato y tamaño de la foto.' }, 400);
      const { readReceiptCents } = await import('./mobileReceiptOcr');
      return json({ cents: await readReceiptCents(photo) });
    }
    if (parts.length === 5 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'payment'
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && UUID.test(parts[4])) {
      if (!['GET', 'POST'].includes(request.method)) return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + parts[2]);
      const member = group.members?.find(m => m.id === parts[4]);
      if (!member) return json({ message: 'Socio no encontrado.' }, 404);
      const id = encodeURIComponent(group.id);
      const [raw, loans, time, receipts, savings] = await Promise.all([
        upstream('/charges/group/' + id), upstream('/loans/group/' + id), upstream('/time'),
        upstream('/receipt-review/pending-for-member/' + id + '/' + member.id) as Promise<PaymentReceipt[]>,
        request.method === 'GET' ? upstream('/charges/group/' + id + '/pay-with-savings/status').catch(error => {
          if (error instanceof UpstreamError && [401, 403].includes(error.status)) throw error;
          return null;
        }) : null,
      ]);
      const now = new Date(time.systemTime);
      const linesFor = (owner: string) => paymentLines(raw, loans, group.modules_config || {}, owner, now);
      const lines = linesFor(member.id);
      const family = paymentFamily(group.members ?? [], member.id, linesFor);
      if (request.method === 'GET') return json({
        groupId: group.id, name: formatMemberName(member), today: ecuadorDay(now), lines, family,
        deposits: depositOptions(group),
        savings: savings?.allowed === true ? {
          people: group.members?.map(m => ({ id: m.id, name: formatMemberName(m) })),
          ids: (raw as (RawCharge & { user_id: string })[]).filter(c => c.user_id === member.id
            && ['fee', 'agasajo', 'adminFee', 'loan_capital', 'loan_interest', 'loan_payment', 'fine'].includes(c.type)
            && ['pending', 'partial'].includes(c.status)).map(c => c.id),
        } : undefined,
        receipts: receipts.map(({ intakeId, parsed }) => ({ id: intakeId, bank: parsed.bankName,
          reference: parsed.transactionId, day: parsed.date, amount: parsed.amount == null ? null : toCents(parsed.amount) })),
      });
      let body: unknown;
      try {
        body = await readJsonLimited(request, 8 * 1024 * 1024);
      } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return json(await response.json(), response.status);
        throw error;
      }
      const batch = paymentBatch(body, lines, receipts, group.id, member.id, now, family);
      if (!batch) return json({ message: 'El saldo o el comprobante cambió, o el reparto no cuadra. Vuelve a abrir el pago.' }, 409);
      const attemptId = (body as { attemptId?: unknown }).attemptId;
      if (attemptId !== undefined && (typeof attemptId !== 'string' || !UUID.test(attemptId))) {
        return json({ message: 'Identificador de pago inválido.' }, 400);
      }
      const image = (body as { imageBase64?: unknown }).imageBase64;
      let manualPhoto: string | undefined;
      if (image != null) {
        if (batch.intakeId) return json({ message: 'Elige un único comprobante.' }, 400);
        const { paymentPhoto } = await import('./mobilePaymentPhoto');
        const photo = await paymentPhoto(image);
        if (!photo) return json({ message: 'Elige una foto JPG, PNG o WebP de hasta 5 MB.' }, 400);
        manualPhoto = photo;
      }
      const result = await upstream('/charges/batch-pay', { method: 'POST', body: JSON.stringify({ ...batch, manualPhoto, attemptId }) });
      if (!result.success || !result.voucherId) return json({ message: 'Verifica el historial antes de repetir el pago.' }, 502);
      return json({ voucherId: result.voucherId });
    }
    if (parts.length === 6 && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'review'
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && UUID.test(parts[4])) {
      const [, , slug, , id, action] = parts;
      const read = request.method === 'GET';
      if (!(read ? ['image', 'loan'] : request.method === 'POST' ? ['simulate', 'approve', 'reject', 'apply', 'dismiss', 'mistake'] : []).includes(action))
        return json({ message: 'Operación no disponible.' }, 405);
      const group: Group = await upstream('/groups/' + slug);
      const groupId = encodeURIComponent(group.id);
      let body: Record<string, unknown> = {};
      if (!read) {
        try {
          const input = await readJsonLimited(request);
          if (!input || typeof input !== 'object' || Array.isArray(input)) return json({ message: 'Datos no válidos.' }, 400);
          body = input as Record<string, unknown>;
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (['dismiss', 'reject'].includes(action) && (reason.length < 3 || reason.length > 255))
        return json({ message: 'Escribe un motivo de 3 a 255 caracteres.' }, 400);
      const changed = () => json({ message: 'Los datos cambiaron. Actualiza la bandeja y vuelve a revisar.' }, 409);
      if (['image', 'apply', 'dismiss', 'mistake'].includes(action)) {
        const rows: { intakeId: string; userId: string; parsedAmount: number | null }[] =
          await upstream('/receipt-review/pending-for-group/' + groupId);
        const row = rows.find(r => r.intakeId === id);
        if (!row) return changed();
        if (read) {
          const response = await backendFetch('/receipt-review/' + id + '/image', { signal: AbortSignal.timeout(15000) }, token);
          if (!response.ok) return json({ message: 'Imagen no disponible.' }, response.status);
          const type = response.headers.get('content-type')?.split(';')[0].trim();
          if (!type || !/^image\/(jpeg|png|webp|gif)$/.test(type)) return json({ message: 'Imagen no válida.' }, 415);
          return new Response(response.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
        }
        if (body.member !== row.userId || body.amount !== row.parsedAmount) return changed();
        if (action === 'mistake') {
          const result = await upstream('/receipt-review/' + id + '/mistake', { method: 'PATCH', body: '{}' });
          return json({ done: result.success === true });
        }
        if (action === 'dismiss') {
          const result = await upstream('/receipt-review/' + id + '/dismiss', { method: 'PATCH', body: JSON.stringify({ reason }) });
          return json({ done: result.success === true });
        }
        if (!row.parsedAmount || row.parsedAmount <= 0) return changed();
        const result = await upstream('/receipt-review/' + id + '/reprocess', { method: 'POST' });
        return json({ done: result.applied === true });
      }
      const rows: AdminLoanRequest[] = await upstream('/loan-requests/group/' + groupId);
      const loan = rows.find(r => r.id === id && r.status === 'pending');
      if (!loan) return changed();
      if (!read && (body.amount !== loan.amount || body.months !== loan.term_months)) return changed();
      if (action === 'reject') {
        const result = await upstream('/loan-requests/' + id + '/reject', { method: 'POST', body: JSON.stringify({ reason }) });
        return json({ done: result.status === 'rejected' });
      }
      const [cash, clock] = await Promise.all([upstream('/loans/group/' + groupId + '/liquidity'), upstream('/time')]);
      const config = group.modules_config?.loans as { interestRate?: number; maxAmount?: number; enabled?: boolean } | undefined;
      const rate = Number(config?.interestRate || 0);
      const maxAmount = Number(config?.maxAmount || 0);
      const [year, month] = ecuadorDay(clock.systemTime).split('-').map(Number);
      const from = new Date(year, month - 1, 15);
      const maxTerm = Math.min(12, maxLoanTermForCycle(group.cycle_year, from));
      const available = cash.availableLiquidity;
      if (!Number.isFinite(available) || !Number.isFinite(rate) || rate < 0 || !Number.isFinite(maxAmount)) return changed();
      const modified = action === 'simulate' || body.proposedAmount !== undefined || body.proposedMonths !== undefined;
      const amount = modified ? body.proposedAmount : loan.amount;
      const termMonths = modified ? body.proposedMonths : loan.term_months;
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 1 || amount > 99999999.99
          || fromCents(toCents(amount)) !== amount || typeof termMonths !== 'number'
          || !Number.isInteger(termMonths) || termMonths < 1 || termMonths > 12) {
        return json({ message: 'Revisa el monto y el plazo de la propuesta.' }, 400);
      }
      const schedule = buildLoanSchedule({ amount, termMonths, ratePercent: rate, from });
      const eligible = config?.enabled !== false && available >= amount && loan.member_status === 'active'
        && (maxAmount <= 0 || amount <= maxAmount) && termMonths <= maxTerm
        && schedule.rows.every(r => r.period.startsWith(group.cycle_year + '-'));
      if (read || action === 'simulate') return json({
        amount, months: termMonths, maxAmount, maxTerm, reason: loan.reason, rate, available, eligible,
        interest: schedule.totalInterest, total: schedule.total,
        rows: schedule.rows.map(r => ({ period: r.period, total: r.total })),
      });
      if (!eligible || body.rate !== rate || body.first !== schedule.rows[0]?.period || body.available !== available) return changed();
      if (modified && (body.total !== schedule.total || typeof body.note !== 'string' || body.note.length > 500)) return changed();
      const terms = modified ? { amount, termMonths, note: String(body.note).trim() } : {};
      const result = await upstream('/loan-requests/' + id + '/approve', { method: 'POST', body: JSON.stringify(terms) });
      return json({ done: result.status === 'approved' });
    }
    if (parts[0] === 'manage' && parts[1] === 'receipts') {
      if (claims.role !== 'admin') return json({ message: 'Solo para la administración de SOMA.' }, 403);
      if (request.method === 'GET' && parts.length === 2) {
        const [rows, groups] = await Promise.all([upstream('/receipt-review/pending?limit=100'), upstream('/groups')]);
        return json(buildReceiptsView(rows as ReceiptRowInput[], groups as Group[]));
      }
      const intake = parts[2];
      if (parts.length !== 4 || !intake || !UUID.test(intake)) return json({ message: 'Ruta no disponible.' }, 404);
      if (request.method === 'GET' && parts[3] === 'image') {
        const response = await backendFetch(`/receipt-review/${intake}/image`, { signal: AbortSignal.timeout(15000) }, token);
        if (!response.ok) return json({ message: 'No se pudo abrir la imagen.' }, response.status);
        const type = response.headers.get('content-type') || '';
        if (!/^image\/(jpeg|png|webp|gif)$/.test(type.split(';')[0].trim())) return json({ message: 'El comprobante no es una imagen.' }, 415);
        return new Response(response.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (request.method === 'POST' && parts[3] === 'retry') {
        return json(await upstream(`/receipt-review/${intake}/retry-processing`, { method: 'POST' }));
      }
      if (request.method === 'POST' && parts[3] === 'mistake') {
        return json(await upstream(`/receipt-review/${intake}/mistake`, { method: 'PATCH', body: '{}' }));
      }
      if (request.method === 'POST' && parts[3] === 'dismiss') {
        let body: { reason?: unknown };
        try {
          body = ((await readJsonLimited(request)) ?? {}) as typeof body;
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 255) : '';
        return json(await upstream(`/receipt-review/${intake}/dismiss`, { method: 'PATCH', body: JSON.stringify(reason ? { reason } : {}) }));
      }
      return json({ message: 'Operación no disponible.' }, 404);
    }
    if (parts[0] === 'manage' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])
        && ['reports','capital','roster','settings','notices'].includes(parts[3]) && parts.length === 5) {
      const capital = parts[3] === 'capital';
      const action = parts[4];
      const roster = parts[3] === 'roster';
      const settings = parts[3] === 'settings';
      const notices = parts[3] === 'notices';
      const list = notices ? noticeReads.includes(action) : settings ? ['summary','history'].includes(action) : roster ? ['list','candidates','families'].includes(action) : capital ? ['summary', 'withdrawals'].includes(action) : reportRead.includes(action);
      if (!(list && request.method === 'GET') && !(request.method === 'POST' && (notices ? noticeWrites : settings ? ['read','save'] : roster ? rosterActions : capital ? capitalWrites : reportWrite).includes(action)))
        return json({ message: 'Operación no disponible.' }, 405);
      let input: unknown = {};
      if (!list) {
        try {
          input = await readJsonLimited(request, notices && action === 'attach' ? 7100000 : 131072);
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
        if (!input || typeof input !== 'object' || Array.isArray(input)) return json({message:'Revisa los datos.'},400);
      }
      const group: Group = await upstream('/groups/' + parts[2]);
      if (notices) {
        if (action === 'document') {
          const response = await backendFetch('/groups/' + group.id + '/welcome/document', { signal: AbortSignal.timeout(15000) }, token);
          if (!response.ok) return json({ message: 'No se pudo abrir el documento.' }, response.status);
          return json({ pdf: Buffer.from(await response.arrayBuffer()).toString('base64') });
        }
        const result = await mobileNotices(group.id,action,input as Record<string,unknown>,upstream,claims.role === 'admin');
        return json(result.data,result.status);
      }
      if (settings) {
        const result = await mobileSettings(group, action, input as Record<string,unknown>, upstream, claims.role === 'admin');
        return json(result.data, result.status);
      }
      if (roster) {
        const result = await mobileRoster(group, action, input as Record<string,unknown>, upstream, claims.role === 'admin');
        return json(result.data, result.status);
      }
      if (capital && action === 'withdrawals') {
        const query = new URL(request.url).searchParams;
        input = { after: query.get('after'), bucket: query.get('bucket'), only: query.get('only') };
      }
      const result = capital ? await mobileCapital(group, action, input as Record<string,unknown>, upstream, claims.role === 'admin') : await mobileReports(group, action, input as Record<string,unknown>, upstream);
      return json(result.data, result.status);
    }
    if (parts[0] === 'manage' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])
        && parts[3] === 'portfolio' && parts.length === 5) {
      const action = parts[4];
      const list = ['list','goals','requests'].includes(action);
      if (!(list && request.method === 'GET') && !(request.method === 'POST' && ['preview','create','delete','reschedule','restructure'].includes(action)))
        return json({ message: 'Operación no disponible.' }, 405);
      let input: unknown = {};
      if (!list) {
        try {
          input = await readJsonLimited(request, 131072);
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
        if (!input || typeof input !== 'object' || Array.isArray(input)) return json({message:'Revisa el préstamo.'},400);
      }
      const group: Group = await upstream('/groups/' + parts[2]);
      const result = await mobilePortfolio(group, action, input as Record<string,unknown>, upstream);
      return json(result.data, result.status);
    }
    if (parts[0] === 'manage' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])
        && parts[3] === 'activity' && parts.length === 5) {
      const action = parts[4];
      const list = action === 'list';
      if (!(list && request.method === 'GET') && !(request.method === 'POST' && ['preview','create','rename','archive'].includes(action)))
        return json({ message: 'Operación no disponible.' }, 405);
      let input: unknown = {};
      if (!list) {
        try {
          input = await readJsonLimited(request, 131072);
        } catch (error) {
          const response = bodyErrorResponse(error);
          if (response) return json(await response.json(), response.status);
          throw error;
        }
        if (!input || typeof input !== 'object' || Array.isArray(input)) return json({message:'Revisa la actividad.'},400);
      }
      const group: Group = await upstream('/groups/' + parts[2]);
      const result = await mobileActivities(group, action, input as Record<string,unknown>, upstream);
      return json(result.data, result.status);
    }
    if (request.method !== 'GET') return json({ message: 'Operación no disponible.' }, 405);
    if (parts.length === 4 && parts[0] === 'manage' && parts[1] === 'groups'
        && parts[3] === 'activities' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])) {
      const group: Group = await upstream('/groups/' + parts[2]);
      const rows = await upstream('/extra-activities/group/' + encodeURIComponent(group.id) + '?view=results');
      if (!Array.isArray(rows) || rows.some(row => !UUID.test(row.id) || typeof row.name !== 'string'
          || typeof row.archived !== 'boolean' || ![row.cost, row.funded, row.payments, row.sales, row.recovered, row.gain].every(Number.isFinite))) {
        return json({ message: 'Resultados de actividades no disponibles.' }, 502);
      }
      return json(rows.map(({ id, name, archived, cost, funded, payments, sales, recovered, gain }) =>
        ({ id, name, archived, cost, funded, payments, sales, recovered, gain })));
    }
    if ((parts.length === 4 || (parts.length === 5 && UUID.test(parts[4])))
        && parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'movements'
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])) {
      const group: Group = await upstream('/groups/' + parts[2]);
      const members = new Set((group.members ?? []).map(member => member.id));
      if (parts.length === 5) {
        const payment = await upstream(`/charges/group/${encodeURIComponent(group.id)}/vouchers/${parts[4]}`);
        const detail = payment?.id === parts[4] ? cashPaymentDetail(payment, members) : null;
        return detail ? json(detail) : json({ message: 'El pago requiere revisión en Caja.' }, 409);
      }
      const year = group.cycle_year;
      if (!Number.isInteger(year)) return json({ message: 'El grupo no tiene un ciclo válido.' }, 409);
      const report: CashStatementData & Pick<MemberReport, 'reversals'> =
        await upstream(`/charges/group/${encodeURIComponent(group.id)}/cash-statement/${year}?audit=1`);
      if (report.year !== year || !Array.isArray(report.reversals)) {
        return json({ message: 'El historial completo aún no está disponible.' }, 502);
      }
      return json({
        year, balance: report.balance,
        entries: report.entries.map(({ id, day, kind, title, detail, amount, balanceAfter, memberId }) => ({
          memberId: memberId && members.has(memberId) ? memberId : undefined,
          id, day, kind, title, amount, balanceAfter,
          // Las notas de un comprobante sin conceptos pueden contener metadatos privados.
          detail: kind === 'payment' ? undefined : detail,
        })),
        reversals: reversalHistory(report.reversals, members).filter(row => row.day?.startsWith(year + '-')),
      });
    }
    if (parts[0] === 'member' && ['results', 'participation', 'history', 'projection', 'closing'].includes(parts[1])) {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      const id = parts[2];
      if (parts.length !== 3 || !UUID.test(id)) return json({ message: 'Grupo no válido.' }, 400);
      const query = new URL(request.url).searchParams;
      const account = query.get('cuenta');
      if (account !== null && (!UUID.test(account) || !['participation', 'history'].includes(parts[1]))) {
        return json({ message: 'Consulta de cuenta no disponible.' }, 400);
      }
      const suffix = account ? '?cuenta=' + account : '';
      if (parts[1] === 'closing') return json(await upstream('/loan-suggestions/mine/closing/' + id));
      if (parts[1] === 'participation' && query.get('view') === 'own') {
        const books = await upstream('/capital/mine/' + id + '/participation' + suffix);
        if (!books.enabled) return json({ enabled: false });
        const own = (p: Record<string, number | boolean>) => ({
          myFunded: p.myFunded, outstanding: p.outstanding, myCapitalReturned: p.myCapitalReturned,
          myEarned: p.myEarned, recovered: p.recovered, recoveredPercent: p.recoveredPercent,
        });
        return json({
          enabled: true, inUse: books.inUse, earned: books.earned, buckets: books.buckets,
          ventures: books.ventures.map((v: typeof books.ventures[number]) => ({
            kind: v.kind, date: v.date, title: v.kind === 'loan' ? 'Préstamo' : v.title, byBucket: v.byBucket,
            ...own(v), positions: Object.fromEntries(Object.keys(v.positions).map(k => [k, own(v.positions[k])])),
          })),
        });
      }
      if (parts[1] !== 'projection') return json(await upstream(`/capital/mine/${id}/${parts[1]}${suffix}`));
      const { available, basis, thresholdPercent, member } = await upstream(`/loan-suggestions/mine/group/${id}`);
      if (!available || !member || member.excluded) return json({ available: false });
      const { attributed, ownPaid, ownPending, goal, gap, payoutIfReach, payoutIfNot, offer, options } = member;
      return json({ available, basis, thresholdPercent, attributed, ownPaid, ownPending, goal, gap,
        payoutIfReach, payoutIfNot, expiresAt: offer?.expiresAt, options: offer && Array.isArray(options) ? options.map(
          ({ amount, termMonths, interest, monthly }: Record<string, number>) => ({
            amount, termMonths, interest, monthly, total: fromCents(toCents(amount) + toCents(interest)),
          })) : [] });
    }
    // Nest valida el permiso de lectura sobre el grupo o la operación para ambos tipos de administrador.
    if (parts[0] === 'manage' && parts[1] === 'results' && parts.length === 3 && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])) {
      const { id } = await upstream(`/groups/${parts[2]}`);
      const summary = await upstream(`/capital/group/${id}?view=results`);
      const books = summary.books ? await upstream(`/capital/group/${id}`) : null;
      return json({ ...summary, ventures: books?.ventures ?? [] });
    }
    if (parts[0] === 'manage' && parts[1] === 'fundings' && parts.length === 4
        && ['loans', 'activities'].includes(parts[2]) && UUID.test(parts[3])) {
      const detail = await upstream(`/capital/${parts[2]}/${parts[3]}/fundings`);
      return json(detail.shares ?? []);
    }
    if (path === 'personal/interest/projection') {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      return await interestProjection('/personal-management/me', new URL(request.url).searchParams);
    }
    if (path === 'personal') {
      const month = new URL(request.url).searchParams.get('month');
      const dashboard = await upstream(`/personal-management/me${month && /^\d{4}-\d{2}$/.test(month) ? `?month=${month}` : ''}`);
      return json(personalView(dashboard));
    }
    if (path === 'personal/groups') return json(await upstream('/personal-management/me/groups'));
    if (path === 'member/responsibilities') {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      const accounts: (Group & { account: string; label: string; notify: boolean; frozen: boolean;
        activity?: PanelEvent[] })[] = await upstream('/groups/mine/responsibilities');
      if (!accounts.length) return json([]);
      const now = new Date((await upstream('/time')).systemTime);
      return json(await Promise.all(accounts.map(async g => {
        const group = groupLabel(g);
        const [raw, loans, closeout] = await Promise.all([
          upstream(`/charges/user/${g.account}/group/${g.id}`),
          upstream(`/loans/user/${g.account}/group/${g.id}`),
          g.frozen ? upstream(`/charges/closeout/mine/group/${g.id}?cuenta=${g.account}`) : null,
        ]);
        const view = buildMemberGroupView({ group, config: g.modules_config ?? {}, roster: [], now, closeout, raw, loans });
        const { today, january, savings, due } = view;
        return { ...group, account: {id: g.account, label: g.label}, notify: g.notify,
          activity: g.notify ? panelEvents(g.activity) : [], card: {
            today, january, savings, due: { overdueTotal: due.overdueTotal, overdueSince: due.overdueSince, next: due.next,
              overdueFines: due.overdueFines,
              nextParts: due.groups.find(g => !g.overdue && g.dueDay === due.next?.dueDay)?.composition,
              overdueParts: due.groups.find(g => g.overdue)?.composition,
              fineLines: due.groups.find(g => g.overdue)?.lines.filter(l => l.fine > 0 || l.concept === 'fine') ?? [] },
            loans: view.loans.filter(l => l.remaining > 0).map(l => ({ remaining: l.remaining })),
            closeout: view.closeout && { entitlement: view.closeout.entitlement, paid: view.closeout.paid, remaining: view.closeout.remaining },
          } };
      })));
    }
    if (path === 'member/panel') {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      const groups: (Group & { frozen: boolean; activity?: PanelEvent[] })[] = await upstream('/groups/mine/panel');
      if (!groups.length) return json([]);
      const [charges, loans, time] = await Promise.all([
        upstream('/charges/mine/panel'), upstream('/loans/mine/panel'), upstream('/time'),
      ]);
      const byGroup = <T extends { group_id: string }>(rows: T[]) => {
        const result = new Map<string, T[]>();
        for (const row of rows) {
          const list = result.get(row.group_id) ?? [];
          list.push(row);
          result.set(row.group_id, list);
        }
        return result;
      };
      const raw = byGroup<RawCharge & { group_id: string }>(charges);
      const contracts = byGroup<{ group_id: string }>(loans);
      const now = new Date(time.systemTime);
      return json(await Promise.all(groups.map(async g => {
        const group = groupLabel(g);
        const closeout = g.frozen ? await upstream(`/charges/closeout/mine/group/${encodeURIComponent(g.id)}`) : null;
        const view = buildMemberGroupView({
          group, config: g.modules_config ?? {}, roster: [], now, closeout,
          raw: raw.get(g.id) ?? [], loans: contracts.get(g.id) ?? [],
        });
        const { today, january, savings, due } = view;
        const activity = panelEvents(g.activity);
        return { ...group, activity, card: {
          today, january, savings, due: { overdueTotal: due.overdueTotal, overdueSince: due.overdueSince, next: due.next,
              overdueFines: due.overdueFines,
              nextParts: due.groups.find(g => !g.overdue && g.dueDay === due.next?.dueDay)?.composition,
              overdueParts: due.groups.find(g => g.overdue)?.composition,
              fineLines: due.groups.find(g => g.overdue)?.lines.filter(l => l.fine > 0 || l.concept === 'fine') ?? [] },
          loans: view.loans.filter(l => l.remaining > 0).map(l => ({ remaining: l.remaining })),
          closeout: view.closeout && { entitlement: view.closeout.entitlement, paid: view.closeout.paid, remaining: view.closeout.remaining },
        } };
      })));
    }
    if (path === 'groups') {
      const groups: Group[] = await upstream(claims.role === 'admin' ? '/groups' : `/groups/user/${encodeURIComponent(claims.sub)}`);
      return json(groups.map(groupLabel));
    }
    // Pantallas nativas del socio: todo calculado aquí, el teléfono solo dibuja (mobileMemberView.ts).
    if (parts.length === 3 && parts[0] === 'member' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2])) {
      if (claims.role !== 'user') return json({ message: 'Solo para socios.' }, 403);
      const slug = parts[2];
      const group: Group = await upstream(`/groups/${encodeURIComponent(slug)}/member-view`);
      const extraAccounts = (group.extraAccounts ?? []).map(({ id, label }) => ({ id, label }));
      const managed = (group.managed ?? []).filter(a => !extraAccounts.some(e => e.id === a.id));
      const choices = [...extraAccounts, ...managed.map(({id, label}) => ({id, label, managed: true}))];
      const account = new URL(request.url).searchParams.get('cuenta');
      if (account !== null && (!UUID.test(account) || !choices.some(item => item.id === account))) {
        return json({ message: 'Esta cuenta no está disponible en el grupo.' }, 403);
      }
      const target = account ?? claims.sub;
      const [raw, loans, time, closeout] = await Promise.all([
        upstream(`/charges/user/${encodeURIComponent(target)}/group/${encodeURIComponent(group.id)}`),
        upstream(`/loans/user/${encodeURIComponent(target)}/group/${encodeURIComponent(group.id)}`),
        upstream('/time'),
        upstream(`/charges/closeout/mine/group/${encodeURIComponent(managed.some(a => a.id === account) ? group.id : slug)}${account ? `?cuenta=${account}` : ''}`).catch(() => null),
      ]);
      const view = buildMemberGroupView({
        group: groupLabel(group),
        config: group.modules_config || {},
        failedMonthsLimit: Number(group.failed_months_limit) || 0,
        raw: raw as RawCharge[],
        loans,
        now: new Date(time.systemTime),
        roster: (group.members || []).map(member => ({ id: member.id, avatar: member.avatar, name: formatMemberName(member), status: member.status })),
        closeout: closeout as MemberCloseout | null,
      });
      return json({ ...view, extraAccounts: choices, selectedAccount: account });
    }
    if (parts[0] === 'manage' && parts[1] === 'groups' && parts[3] === 'members' && parts[5] === 'history'
        && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2]) && UUID.test(parts[4])
        && (parts.length === 6 || (parts.length === 7 && UUID.test(parts[6])))) {
      const group: Group = await upstream('/groups/' + parts[2]);
      if (!group.members?.some(m => m.id === parts[4])) return json({ message: 'El socio no pertenece al grupo.' }, 404);
      const base = `/charges/group/${encodeURIComponent(group.id)}/member/${parts[4]}`;
      if (parts.length === 6) {
        const [report, actions] = await Promise.all([upstream(base + '/report?shared=1'), upstream(base + '/actions')]);
        return json(mobileMemberHistory(report, actions, new Map(group.members.map(m => [m.id, formatMemberName(m)]))));
      }
      const report: MemberReport = await upstream(base + '/report');
      const row = report.payments.find(p => p.voucher_id === parts[6]);
      const photo = row?.manual_photo ? base + '/photo/' + parts[6]
        : row?.intake_id && UUID.test(row.intake_id) ? '/receipt-review/' + row.intake_id + '/image' : null;
      if (!photo) return json({ message: 'Fotografía no disponible.' }, 404);
      const response = await backendFetch(photo, { signal: AbortSignal.timeout(15000) }, token);
      if (!response.ok) return json({ message: 'No se pudo abrir el comprobante.' }, response.status);
      const type = response.headers.get('content-type')?.split(';')[0].trim();
      if (!type || !/^image\/(jpeg|png|webp|gif)$/.test(type)) return json({ message: 'Imagen no válida.' }, 415);
      return new Response(response.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    // Caja nativa de la gestión (docs/app-nativa.md → «Caja nativa»): el administrador de SOMA o el
    // socio que administra ESE grupo. Quién entra lo decide el backend (@GroupAdmin en /groups/:id,
    // /charges/group y /loans/group); aquí solo se calcula, con las funciones del panel del socio.
    if (parts[0] === 'manage' && parts[1] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[2] ?? '')
        && ((parts.length === 4 && ['cash', 'pending'].includes(parts[3])) || (parts.length === 5 && parts[3] === 'members' && UUID.test(parts[4])))) {
      const group: Group & { members?: CashMember[] } = await upstream(`/groups/${encodeURIComponent(parts[2])}`);
      if (!group?.id) return json({ message: 'Grupo no encontrado.' }, 404);
      if (parts[3] === 'pending') {
        const [receipts, requests]: [Array<{ userId: string; intakeId: string; parsedAmount: number | null }>, AdminLoanRequest[]] = await Promise.all([
          upstream(`/receipt-review/pending-for-group/${encodeURIComponent(group.id)}`),
          upstream(`/loan-requests/group/${encodeURIComponent(group.id)}`),
        ]);
        const avatars = new Map(group.members?.map(m => [m.id, m.avatar]));
        const names = new Map(group.members?.map(m => [m.id, formatMemberName(m)]));
        return json({
          receipts: receipts.map(r => ({
            id: r.intakeId, avatar: avatars.get(r.userId), member: r.userId, name: names.get(r.userId) || 'Socio por verificar', amount: r.parsedAmount,
          })),
          loans: requests.filter(r => r.status === 'pending').map(r => ({
            id: r.id, avatar: avatars.get(r.user_id), name: formatMemberName(r), amount: r.amount, months: r.term_months,
          })),
        });
      }
      const [raw, loans, time] = await Promise.all([
        upstream(`/charges/group/${encodeURIComponent(group.id)}`),
        upstream(`/loans/group/${encodeURIComponent(group.id)}`),
        upstream('/time'),
      ]);
      const now = new Date(time.systemTime);
      const info = { id: group.id, name: group.name, slug: group.slug, cycleYear: group.cycle_year };
      if (parts[3] === 'cash') {
        const view = buildCashView({ group: info, config: group.modules_config || {}, members: group.members || [], charges: raw as RawCharge[], loans, now });
        // La hora exacta de lectura cambia en cada GET. El día de Ecuador y los importes
        // recién calculados siguen formando parte de la versión de Caja.
        return json(view, 200, { ...view, asOf: undefined });
      }
      const member = (group.members || []).find(m => m.id === parts[4]);
      if (!member) return json({ message: 'El socio no pertenece a este grupo.' }, 404);
      const own = (rows: Array<{ user_id?: string }>) => rows.filter(row => row.user_id === member.id);
      const hasFamily = !!paymentFamily(group.members || [], member.id, owner =>
        paymentLines(raw, loans, group.modules_config || {}, owner, now));
      return json({
        hasFamily,
        periods: cashPeriods(enrichAll(own(raw) as RawCharge[], group.modules_config || {}, now, loans.filter((loan: { user_id?: string }) => loan.user_id === member.id)), info.cycleYear),
        member: { id: member.id, avatar: member.avatar, name: formatMemberName(member), status: member.status || 'active' },
        view: buildMemberGroupView({
          group: { ...info, memberCount: group.member_count },
          config: group.modules_config || {},
          failedMonthsLimit: Number(group.failed_months_limit) || 0,
          raw: own(raw) as RawCharge[],
          loans: own(loans),
          now,
          roster: [],
          closeout: null,
        }),
      });
    }
    if (parts.length === 2 && parts[0] === 'groups' && /^[a-zA-Z0-9-]{1,120}$/.test(parts[1])) {
      const group: Group = await upstream(`/groups/${encodeURIComponent(parts[1])}/member-view`);
      const requestedMember = new URL(request.url).searchParams.get('member');
      if (requestedMember && claims.role !== 'admin' && requestedMember !== claims.sub) return json({ message: 'No puedes consultar los registros de otra persona.' }, 403);
      const memberId = claims.role === 'admin' ? requestedMember : claims.sub;
      if (!memberId) return json({ group: groupLabel(group), members: (group.members || []).map(member => ({ id: member.id, avatar: member.avatar, name: formatMemberName(member), status: member.status })) });
      const member = group.members?.find(member => member.id === memberId);
      if (!member) return json({ message: 'El socio no pertenece a este grupo.' }, 403);
      const [raw, loans, time] = await Promise.all([
        upstream(`/charges/user/${encodeURIComponent(memberId)}/group/${encodeURIComponent(group.id)}`),
        upstream(`/loans/user/${encodeURIComponent(memberId)}/group/${encodeURIComponent(group.id)}`),
        upstream('/time'),
      ]);
      const now = new Date(time.systemTime);
      const charges = enrichAll(raw as RawCharge[], group.modules_config || {}, now, loans);
      return json({ group: groupLabel(group), member: { id: member.id, avatar: member.avatar, name: formatMemberName(member), status: member.status }, asOf: now.toISOString(), kpis: computeKpis(charges, now), charges, loans: buildLoanViews(loans, charges) });
    }
    return json({ message: 'Ruta no disponible.' }, 404);
  } catch (error) {
    if (error instanceof UpstreamError) return json(error.data, error.status);
    return json({ message: 'No se pudo consultar SOMA. Intenta nuevamente.' }, 502);
  }
}
