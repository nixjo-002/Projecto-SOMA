import { createHash } from 'node:crypto';
import { configurationChanges, labels, type Entry } from './configHistory';

type Data = Record<string, unknown>;
type Group = {
  id: string;
  cycle_year: number;
  modules_config?: Data;
  capital_books?: boolean;
  capital_books_locked_since?: string | null;
  failed_months_limit?: number;
};
const modules = ['fees', 'adminFee', 'agasajo', 'loans', 'extraActivity'];
const fineFields: Record<string, string[]> = {
  none: [],
  fixed: ['fineAmount'],
  percentage_fixed: ['finePercentage'],
  daily_simple: ['fineDailyPercentage'],
  step_cumulative: ['fineInitialPercentage', 'fineDailyPercentageStep'],
};
const ok = (data: unknown) => ({ status: 200, data });
const bad = (message = 'Revisa los valores antes de guardar.', status = 400) => ({ status, data: { message } });
const revision = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
function number(v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER, integer = false) {
  if (typeof v !== 'number' && typeof v !== 'string') return false;
  return (
    /^\d+(\.\d{1,2})?$/.test(String(v)) &&
    Number(v) >= min &&
    Number(v) <= max &&
    Number.isSafeInteger(Math.round(Number(v) * 100)) &&
    (!integer || Number.isInteger(Number(v)))
  );
}
function fields(key: string) {
  return [
    'enabled',
    ...(key === 'extraActivity' ? [] : ['paymentDayOfMonth']),
    ...(['fees', 'adminFee', 'agasajo'].includes(key) ? ['amount'] : []),
    ...(key === 'fees'
      ? ['skipDecember']
      : key === 'agasajo'
        ? ['months']
        : key === 'loans'
          ? ['interestRate', 'maxAmount']
          : []),
    ...(key === 'adminFee' ? [] : ['fineType', ...Object.values(fineFields).flat()]),
  ];
}
function modulePatch(key: string, value: Data): Data | null {
  if (typeof value.enabled !== 'boolean') return null;
  const patch: Data = { enabled: value.enabled };
  if (!value.enabled) return patch;
  if (key === 'fees' || key === 'adminFee') patch.frequency = 'monthly';
  if (key === 'fees' && typeof value.skipDecember !== 'boolean') return null;
  const type = String(value.fineType);
  if (key !== 'adminFee' && !Object.hasOwn(fineFields, type)) return null;
  for (const k of fields(key)) {
    if (k === 'enabled') continue;
    if (k === 'skipDecember' || k === 'fineType') {
      patch[k] = value[k];
      continue;
    }
    if (k.startsWith('fine') && !fineFields[type].includes(k)) continue;
    const v = value[k];
    if (
      !(k === 'paymentDayOfMonth'
        ? number(v, 1, 31, true)
        : k === 'months'
          ? number(v, 1, 12, true)
          : number(v, k === 'amount' ? 0.01 : 0))
    )
      return null;
    patch[k] = String(v);
  }
  return patch;
}
export async function mobileSettings(
  group: Group,
  action: string,
  input: Data,
  fetch: (url: string, options?: RequestInit) => Promise<unknown>,
  admin: boolean,
) {
  const root = '/groups/' + group.id;
  const charge = '/charges/group/' + group.id;
  const config = group.modules_config ?? {};
  const base = (k: string) => (config[k] ?? {}) as Data;
  const select = (data: Data, keys: string[]) => Object.fromEntries(keys.map((k) => [k, data[k]]));
  const routes: Record<string, string> = {
    annual: root + '/annual-policy',
    receipts: root + '/receipt-automation',
    chat: root + '/whatsapp-chat',
    messages: root + '/group-chat-messages',
    birthday: root + '/birthdays',
    suggestions: root + '/loan-suggestions',
    fines: charge + '/soma-fines',
    limit: charge + '/failed-months/limit',
    capital: root + '/capital-books',
  };
  if (action === 'summary')
    return ok({
      year: group.cycle_year,
      capital: !!group.capital_books,
      limit: Number(group.failed_months_limit ?? 0),
      modules: Object.fromEntries(modules.map((k) => [k, select(base(k), fields(k))])),
    });
  if (action === 'history') {
    const entries = (await fetch(root + '/config-history')) as Entry[];
    return ok(
      entries.map((e) => ({
        id: e.id,
        label: labels[e.section] || 'Configuración',
        actor: e.actor_name?.trim() && e.actor_name.trim() !== '-' ? e.actor_name : 'Sistema',
        at: e.changed_at,
        changes: configurationChanges(e.previous_config ?? {}, e.applied_config ?? {}).filter(
          (c) => admin || !c.label.includes('Cuenta receptora'),
        ),
      })),
    );
  }
  const key = String(input.key);
  if (!modules.includes(key) && !Object.hasOwn(routes, key)) return bad();
  if (action === 'save' && !admin) return bad('Solo la administración de SOMA puede guardar cambios.', 403);
  const isModule = modules.includes(key);
  const raw = isModule
    ? base(key)
    : key === 'capital'
      ? { enabled: !!group.capital_books, locked: !!group.capital_books_locked_since }
      : key === 'limit'
        ? { limit: Number(group.failed_months_limit ?? 0) }
        : ((await fetch(routes[key])) as Data);
  const annual = [
    'thresholdPercent',
    'bonusPercent',
    'suspensionRetentionPercent',
    ...(raw.supportsRewards ? ['rewardPercent'] : []),
  ];
  const keys = isModule
    ? fields(key)
    : key === 'annual'
      ? annual
      : key === 'receipts'
        ? ['enabled', 'dailyCap', 'maxAmount', 'destinationName', 'destinationAccount']
        : key === 'limit'
          ? ['limit']
          : key === 'chat'
            ? ['linked']
            : ['messages', 'suggestions'].includes(key)
              ? ['enabled', 'test']
              : ['enabled'];
  const values = select(key === 'annual' ? (raw.policy as Data) : raw, keys);
  if (isModule) {
    values.enabled = raw.enabled === true;
    if (key === 'fees') values.skipDecember = raw.skipDecember === true || raw.skipDecember === 'true';
    if (key !== 'adminFee') values.fineType = raw.fineType || 'none';
    if (key !== 'extraActivity')
      values.paymentDayOfMonth =
        raw.paymentDayOfMonth || (key === 'agasajo' && base('fees').paymentDayOfMonth) || 15;
    if (key === 'agasajo') values.months = raw.months || 1;
  }
  const version = revision([group.id, key, values, raw.locked]);
  if (action === 'read')
    return ok({
      values,
      version,
      locked: !!raw.locked,
      info: select(raw, [
        'linked',
        'collected',
        'count',
        'preview',
        'previews',
        'adminPhoneConfigured',
        'receipts',
        ...(admin ? ['linkCode'] : []),
      ]),
    });
  if (action !== 'save' || input.version !== version || raw.locked)
    return bad('La configuración cambió o quedó bloqueada. Vuelve a abrir el ajuste.', 409);
  const draft = input.values as Data;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return bad();
  let body = select(draft, keys);
  let method = key === 'annual' || key === 'receipts' || isModule ? 'POST' : 'PUT';
  if (isModule) {
    const patch = modulePatch(key, draft);
    if (!patch) return bad();
    body = { ...config, [key]: { ...base(key), ...patch } };
  } else if (key === 'annual') {
    for (const k of keys) {
      if (!number(body[k], 0, k === 'rewardPercent' ? 50 : 100)) return bad();
      body[k] = Number(body[k]);
    }
  } else if (key === 'limit') {
    if (!number(body.limit, 0, 12, true)) return bad();
    body.limit = Number(body.limit);
  } else if (key === 'chat') {
    if (!raw.linked || draft.linked !== false) return bad();
    method = 'DELETE';
  } else {
    if (typeof body.enabled !== 'boolean' || (keys.includes('test') && typeof body.test !== 'boolean'))
      return bad();
    if (key === 'receipts') {
      if (
        !number(body.dailyCap, 1, 500, true) ||
        !/^([0-9]{4,30})?$/.test(String(body.destinationAccount)) ||
        typeof body.destinationName !== 'string' ||
        body.destinationName.length > 160
      )
        return bad();
      body.dailyCap = Number(body.dailyCap);
      if (body.maxAmount === '' || body.maxAmount == null) body.maxAmount = null;
      else if (number(body.maxAmount, 1, 100000)) body.maxAmount = Number(body.maxAmount);
      else return bad();
    }
  }
  const result = (await fetch(isModule ? root + '/config' : routes[key], {
    method,
    ...(method === 'DELETE' ? {} : { body: JSON.stringify(body) }),
  })) as { success?: boolean };
  return result?.success === false ? bad('No se pudo guardar.', 409) : ok({ success: true });
}
