import type { ResponsibilitiesResponse } from './families';
import { formatMemberName, type MemberNameParts } from './memberName';
import { nestUnderOwner, extraAccountOwner, extraAccountShortName } from './extraAccountOrder';
import { groupTemplate, itemKey, memberChargeItemsPayload, type TemplateItem } from './memberChargeTemplate';
import { createHash } from 'node:crypto';

type Person = MemberNameParts & {
  id: string;
  avatar?: string | null;
  status?: string;
  is_active?: boolean;
  is_soma?: boolean;
  is_extra_account?: boolean;
  family_head_id?: string | null;
  family_head_name?: string | null;
  notification_mode?: string;
  is_group_admin?: boolean;
  suspended_reason?: string | null;
  telefono?: string;
  email?: string;
  cedula?: string;
  fecha_nacimiento?: string;
};
type Input = Record<string, unknown>;
const ok = (data: unknown) => ({ status: 200, data });
const bad = (message = 'Revisa los datos del socio.', status = 400) => ({ status, data: { message } });
const stale = () => bad('La información cambió. Actualiza la lista antes de continuar.', 409);
const str = (s: unknown) => (typeof s === 'string' ? s.trim() : '');
const regular = (p: Person) => !p.is_soma && !p.is_extra_account;
const revision = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
function profile(m: Partial<Person>) {
  return {
    first_name: str(m.first_name),
    middle_name: str(m.middle_name),
    last_name: str(m.last_name),
    second_last_name: str(m.second_last_name),
    cedula: str(m.cedula),
    telefono: str(m.telefono),
    email: str(m.email),
    fecha_nacimiento: str(m.fecha_nacimiento).slice(0, 10),
  };
}
function member(m: Person, admin: boolean) {
  return {
    id: m.id,
    name: formatMemberName(m),
    avatar: m.avatar,
    status: m.status || 'active',
    soma: !!m.is_soma,
    extra: !!m.is_extra_account,
    short: m.is_extra_account ? extraAccountShortName(m.first_name) : undefined,
    head: m.family_head_id || null,
    headName: m.family_head_name || null,
    mode: m.notification_mode || 'own',
    manager: !!m.is_group_admin,
    reason: m.suspended_reason || null,
    ...(admin && regular(m) ? { profile: profile(m) } : {}),
  };
}
export const rosterActions = [
  'add',
  'soma',
  'assign',
  'extra',
  'rename',
  'edit',
  'family',
  'alerts',
  'manager',
  'remove',
  'status',
  'template',
  'guarantors',
  'guarantor',
];
export async function mobileRoster(
  group: { id: string; cycle_year: number; members?: Person[] },
  action: string,
  input: Input,
  fetch: (url: string, options?: RequestInit) => Promise<unknown>,
  admin: boolean,
) {
  if (!admin && !['list', 'status', 'families'].includes(action))
    return bad('Solo para la administración de SOMA.', 403);
  const people = group.members;
  if (!Array.isArray(people)) return bad('No se pudo consultar la lista.', 502);
  const base = '/groups/' + group.id;
  const path = base + '/members';
  const find = (id: unknown) => people.find((m) => m.id === id);
  const send = async (url: string, body?: object, method = 'POST') => {
    const r = (await fetch(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) })) as {
      success?: boolean;
      created?: number;
      userId?: string;
      welcomeSent?: boolean;
    };
    if (r?.success === false) return stale();
    return ok({ success: true, created: r?.created, userId: r?.userId, welcomeSent: r?.welcomeSent });
  };
  if (action === 'families') {
    const detail = (await fetch(base + '/responsibilities')) as ResponsibilitiesResponse;
    if (detail.group.id !== group.id) return stale();
    const members = new Map(detail.members.map((m) => [m.id, m]));
    return ok({
      year: group.cycle_year,
      people: people
        .map((m) => {
          const r = members.get(m.id);
          return {
            ...member(m, false),
            guarantor: r?.guarantorId,
            isNew: r?.isNew,
            hasPhone: r?.hasPhone,
            suggestion: detail.suggestions.find((x) => x.userId === m.id)?.headId,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    });
  }
  if (action === 'list') {
    const rows = nestUnderOwner(
      [...people].sort((a, b) => formatMemberName(a).localeCompare(formatMemberName(b), 'es')),
      (p) => p.id,
      extraAccountOwner,
    );
    return ok({ year: group.cycle_year, people: rows.map((m) => member(m, admin)) });
  }
  if (['candidates', 'add', 'soma'].includes(action)) {
    const users = ((await fetch('/auth/admin/users')) as Person[]).filter((p) => p.is_active && regular(p));
    if (action === 'candidates')
      return ok(users.map((p) => ({ id: p.id, name: formatMemberName(p), suffix: p.cedula?.slice(-4) })));
    if (action === 'soma') {
      if (
        !users.some((u) => u.id === input.id) ||
        input.previous !== (people.find((m) => m.is_soma)?.family_head_id ?? null)
      )
        return stale();
      return send(base + '/soma-member', { responsibleId: input.id });
    }
    const ids = input.ids;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => find(id) || !users.some((u) => u.id === id))
    )
      return stale();
    return send(path, { members: ids });
  }
  const m = find(input.id);
  if (!m) return stale();
  const target = path + '/' + m.id;
  if (action === 'guarantors' || action === 'guarantor') {
    if (!regular(m)) return bad();
    const detail = (await fetch(base + '/responsibilities')) as ResponsibilitiesResponse;
    const current = detail.members.find((x) => x.id === m.id);
    if (!current || detail.group.id !== group.id) return stale();
    const eligible = new Set(detail.members.filter((x) => x.canGuarantee.eligible).map((x) => x.id));
    const candidates = people
      .filter((x) => x.id !== m.id && regular(x) && eligible.has(x.id))
      .map((x) => ({ id: x.id, name: formatMemberName(x) }));
    if (action === 'guarantors') return ok({ current: current.guarantorId, candidates });
    if (input.previous !== current.guarantorId || input.guarantee === current.guarantorId) return stale();
    if (input.guarantee !== null && !candidates.some((c) => c.id === input.guarantee))
      return bad('El aval ya no está disponible.');
    return send(target + '/guarantor', { guarantorId: input.guarantee });
  }
  if (action === 'status') {
    if (
      !['active', 'suspended'].includes(m.status || 'active') ||
      typeof input.suspended !== 'boolean' ||
      input.suspended === (m.status === 'suspended')
    )
      return stale();
    if (input.suspended && !str(input.reason)) return bad('Escribe el motivo de la suspensión.');
    return send(target + '/suspension', {
      suspended: input.suspended,
      reason: input.suspended ? str(input.reason) : '',
    });
  }
  if (action === 'remove') {
    if (m.is_soma || m.status === 'settled' || people.some((p) => p.family_head_id === m.id))
      return bad('Revisa las cuentas y dependientes antes de quitar al socio.');
    return send(target, undefined, 'DELETE');
  }
  if (action === 'template' || action === 'assign') {
    if (m.status !== 'active') return stale();
    const { items } = (await fetch(target + '/charges')) as { items: TemplateItem[] };
    const rows = groupTemplate(items.filter((i) => !i.alreadyHas)).flatMap((g) =>
      g.items.map((i) => ({ key: itemKey(i), label: g.label, period: i.period, amount: Number(i.amount) })),
    );
    const version = revision([m.id, rows]);
    if (action === 'template') return ok({ version, rows });
    if (input.version !== version || !Array.isArray(input.keys) || !input.keys.length) return stale();
    const selected = new Set(input.keys);
    const chosen = memberChargeItemsPayload(items.filter((i) => !i.alreadyHas && selected.has(itemKey(i))));
    if (chosen.length !== input.keys.length || chosen.some((i) => !i.period.startsWith(group.cycle_year + '-')))
      return stale();
    return send(target + '/charges', { items: chosen });
  }
  if (action === 'extra' || action === 'rename') {
    if (typeof input.name !== 'string' || str(input.name).length > 40) return bad();
    if (action === 'rename' && m.is_extra_account)
      return send(base + '/extra-accounts/' + m.id, { name: str(input.name) }, 'PATCH');
    if (action === 'extra' && regular(m) && m.status === 'active')
      return send(target + '/extra-account', { name: str(input.name) });
    return bad();
  }
  if (!regular(m)) return bad();
  if (action === 'family') {
    if (input.previous !== (m.family_head_id ?? null)) return stale();
    const head = find(input.head);
    if (input.head !== null && (!head || !regular(head) || head.id === m.id)) return bad();
    return send(target + '/family-head', { headId: input.head });
  }
  if (action === 'alerts' && m.family_head_id && ['own', 'head_only', 'both'].includes(str(input.mode)))
    return send(target + '/notification-mode', { mode: input.mode });
  if (action === 'manager' && typeof input.enabled === 'boolean' && input.enabled !== !!m.is_group_admin)
    return send(target + '/group-admin', { isGroupAdmin: input.enabled });
  if (action === 'edit') {
    const current = profile(m);
    const before = input.previous as Input;
    if (!before || Object.entries(current).some(([k, v]) => v !== before[k])) return stale();
    if (Object.keys(current).some((k) => typeof input[k] !== 'string')) return bad();
    const p = profile(input);
    if (!p.first_name || !p.last_name || !/^\d{10}$/.test(p.cedula) || !p.email || !p.telefono) return bad();
    if (
      p.fecha_nacimiento &&
      (!/^\d{4}-\d\d-\d\d$/.test(p.fecha_nacimiento) ||
        !Number.isFinite(Date.parse(p.fecha_nacimiento)) ||
        new Date(p.fecha_nacimiento).toISOString().slice(0, 10) !== p.fecha_nacimiento)
    )
      return bad();
    return send('/auth/admin/update/' + m.id, { ...p, fecha_nacimiento: p.fecha_nacimiento || null });
  }
  return bad();
}
