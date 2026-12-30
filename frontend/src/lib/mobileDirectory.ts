import { createHash } from 'node:crypto';
import { userUpdatePayload, type EditableUser } from './apiPayloads';
import { formatMemberName } from './memberName';
import { FIELD_LABEL, requestValueText, type ProfileField } from './profile';
import { deletionOutcomeText, type DeletionPlan } from './accountDeletion';
import { inverseRoles, type FamiliesResponse } from './families';

type User = EditableUser & { id: string; is_active: boolean; whatsapp_verified: boolean; group_names: string[] };
type RequestRow = {
  id: string;
  userId: string;
  status: string;
  fullName: string;
  field: ProfileField;
  currentValue: Record<string, string>;
  requestedValue: Record<string, string>;
  note: string;
  reason: string;
  plan?: DeletionPlan;
};
type Group = {
  id: string;
  name: string;
  cycle_year: number;
  member_count: number;
  slug: string;
  link_code: string;
  icon: string;
};
type Data = Record<string, unknown>;
const ok = (data: unknown) => ({ status: 200, data });
const bad = (message = 'Revisa los datos.', status = 400) => ({ status, data: { message } });
const stale = () => bad('Los datos cambiaron. Actualiza la lista y revisa de nuevo.', 409);
const version = (row: unknown) => createHash('sha256').update(JSON.stringify(row)).digest('hex');
const text = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
const uuid = (x: unknown): x is string =>
  typeof x === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const icons = [
  'PiggyBank',
  'Users',
  'Calendar',
  'Wallet',
  'Vault',
  'Banknote',
  'Home',
  'Car',
  'Building2',
  'Landmark',
  'Briefcase',
  'TrendingUp',
  'PieChart',
  'Target',
  'Diamond',
  'Crown',
  'Award',
  'ShieldCheck',
];
export const directoryReads = ['accounts', 'groups', 'requests', 'families', 'candidates'];
export const directoryWrites = [
  'create',
  'remove-group',
  'bulk-approve',
  'bulk-suspend',
  'bulk-delete',
  'update',
  'verify-whatsapp',
  'reset-password',
  'resolve',
  'link',
  'unlink',
];
function account(u: User) {
  const row = {
    id: u.id,
    name: formatMemberName(u),
    active: u.is_active,
    verified: u.whatsapp_verified,
    groups: u.group_names,
    profile: userUpdatePayload(u),
  };
  return { ...row, version: version(row) };
}
export async function mobileDirectory(
  action: string,
  input: Data,
  fetch: (url: string, options?: RequestInit) => Promise<unknown>,
  admin: boolean,
) {
  if (!admin) return bad('Solo para administración de SOMA.', 403);
  if (![...directoryReads, ...directoryWrites].includes(action)) return bad('Acción no disponible.', 404);
  const send = async (url: string, body?: object, method = 'POST') => {
    const result = (await fetch(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) })) as {
      success?: boolean;
      group?: Group;
      results?: { status: string }[];
      updated?: number;
    };
    if (result?.success === false) return stale();
    if (action === 'create') return ok({ slug: result.group?.slug });
    const failed = result?.results?.filter((x) => x.status !== 'fulfilled').length ?? 0;
    return ok({ failed });
  };
  if (action === 'groups' || action === 'remove-group') {
    const groups = (await fetch('/groups')) as Group[];
    if (action === 'groups')
      return ok(
        groups.map((g) => ({
          id: g.id,
          slug: g.slug,
          name: g.name,
          cycleYear: g.cycle_year,
          memberCount: g.member_count,
          icon: g.icon,
          code: g.link_code,
          version: version([g.name, g.cycle_year, g.member_count]),
        })),
      );
    const g = groups.find((x) => x.id === input.id);
    if (
      !g ||
      !uuid(input.id) ||
      input.version !== version([g.name, g.cycle_year, g.member_count]) ||
      input.name !== g.name
    )
      return stale();
    return send('/groups/' + g.id, undefined, 'DELETE');
  }
  if (action === 'requests' || action === 'resolve') {
    const [changes, closures] = await Promise.all(
      ['/profile/requests', '/profile/deletion-requests'].map(async (url) => (await fetch(url)) as RequestRow[]),
    );
    const rows = [
      ...changes.map((r) => ({ r, closure: false })),
      ...closures.map((r) => ({ r, closure: true })),
    ].filter((x) => x.r.status === 'pending');
    if (action === 'requests')
      return ok(
        rows.map(({ r, closure }) => ({
          id: r.id,
          userId: r.userId,
          name: r.fullName,
          closure,
          version: version(r),
          title: closure ? 'Eliminar cuenta' : FIELD_LABEL[r.field],
          before: closure ? '' : requestValueText(r.field, r.currentValue),
          after: closure
            ? r.plan
              ? deletionOutcomeText(r.plan.outcome)
              : 'Sin evaluación disponible'
            : requestValueText(r.field, r.requestedValue),
          note: closure ? r.reason : r.note,
          blockers: closure ? (r.plan?.blockers ?? ['No se pudo evaluar la cuenta.']) : [],
        })),
      );
    const item = rows.find((x) => x.r.id === input.id && x.closure === input.closure);
    if (!item || !uuid(input.id) || version(item.r) !== input.version || typeof input.approve !== 'boolean')
      return stale();
    if (item.closure && input.approve && (!item.r.plan || item.r.plan.blockers.length))
      return bad('Primero resuelve los pendientes de la cuenta.');
    return send(
      '/profile/' +
        (item.closure ? 'deletion-requests' : 'requests') +
        '/' +
        input.id +
        '/' +
        (!input.approve ? 'reject' : item.closure ? 'complete' : 'approve'),
      text(input.note) ? { note: text(input.note) } : {},
    );
  }
  if (['families', 'link', 'unlink'].includes(action)) {
    const f = (await fetch('/families')) as FamiliesResponse;
    if (action === 'families') return ok({ kinds: f.kinds, relationships: f.relationships });
    const { personId, relativeId, role, inverseRole } = input;
    if (!uuid(personId) || !uuid(relativeId) || personId === relativeId) return bad();
    const rel = f.relationships.find(
      (r) => (r.userA === personId && r.userB === relativeId) || (r.userB === personId && r.userA === relativeId),
    );
    if (action === 'unlink')
      return rel && uuid(input.id) && rel.id === input.id && rel.aRole === input.aRole && rel.bRole === input.bRole
        ? send('/families/relationships/' + input.id, undefined, 'DELETE')
        : stale();
    if (rel) return stale();
    if (!inverseRoles(f.kinds, text(role)).includes(text(inverseRole))) return bad();
    return send('/families/relationships', {
      personId,
      relativeId,
      role: text(role),
      inverseRole: text(inverseRole),
    });
  }
  const users = ((await fetch('/auth/admin/users')) as User[]).map(account);
  if (action === 'accounts') return ok(users);
  if (action === 'candidates')
    return ok(
      users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, suffix: u.profile.cedula.slice(-4) })),
    );
  const byId = new Map(users.map((u) => [u.id, u]));
  if (action === 'create') {
    const { members, cycleYear, icon } = input;
    if (
      !text(input.name) ||
      typeof cycleYear !== 'number' ||
      !Number.isInteger(cycleYear) ||
      cycleYear < 2000 ||
      cycleYear > 2100 ||
      !icons.includes(text(icon)) ||
      !Array.isArray(members) ||
      new Set(members).size !== members.length
    )
      return bad();
    if (members.some((id) => !uuid(id) || !byId.get(id)?.active)) return stale();
    return send('/groups', { name: text(input.name), cycleYear, icon: text(icon), members });
  }
  if (action.startsWith('bulk-')) {
    const selected = input.selected;
    if (
      !Array.isArray(selected) ||
      !selected.length ||
      selected.some((x) => !uuid(x?.id) || !byId.has(x.id) || byId.get(x.id)?.version !== x.version)
    )
      return stale();
    const ids = selected.map((x) => x.id);
    if (
      new Set(ids).size !== ids.length ||
      ids.some((id) => action !== 'bulk-delete' && byId.get(id)?.active === (action === 'bulk-approve'))
    )
      return bad();
    return send('/auth/admin/' + action, { ids });
  }
  if (!uuid(input.id)) return bad();
  const current = byId.get(input.id);
  if (!current || current.version !== input.version) return stale();
  const target = '/auth/admin/' + action + '/' + input.id;
  if (action === 'update') {
    const profile = input.profile as Data;
    if (!profile || typeof profile !== 'object') return bad();
    const clean = Object.fromEntries(Object.entries(profile).map(([k, v]) => [k, text(v)]));
    if (
      !clean.first_name ||
      !clean.last_name ||
      !/^\d{10}$/.test(clean.cedula) ||
      !clean.email ||
      (current.profile.telefono && !clean.telefono)
    )
      return bad();
    return send(target, userUpdatePayload(clean));
  }
  if (action === 'verify-whatsapp' && (current.verified || !current.profile.telefono)) return bad();
  return send(target);
}
