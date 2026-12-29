import { createHash } from 'node:crypto';
import {
  allowedMonths,
  conceptsFor,
  cycleChargesPayload,
  cycleTerms,
  defaultPlan,
  plannedItems,
  summarizePlan,
  type CycleConcept,
  type CyclePlan,
  type ExistingCharge,
} from './cycleChargePlan';
import { formatMemberName, type MemberNameParts } from './memberName';
import { enrichAll, type RawCharge } from './memberFinance';
import { ecuadorDay } from './memberPanel';
import { toCents } from '@/utils/money';
import { isAdvanceFee } from './advanceFee';

type Group = {
  id: string;
  cycle_year: number;
  modules_config?: Record<string, unknown>;
  members?: (MemberNameParts & { id: string; status: string; is_soma?: boolean })[];
};

export function cycleEditor(group: Group, charges: ExistingCharge[]) {
  const year = group.cycle_year;
  const terms = cycleTerms(group.modules_config as Parameters<typeof cycleTerms>[0]);
  const roster = (group.members ?? [])
    .map((m) => ({
      id: m.id,
      name: formatMemberName(m),
      isSoma: m.is_soma === true,
      inactive: ['suspended', 'settled'].includes(m.status),
    }))
    .sort(
      (a, b) =>
        Number(a.inactive) - Number(b.inactive) || a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id),
    );
  const existing = charges.filter((c) => c.period?.startsWith(year + '-'));
  const initial = defaultPlan(terms, roster, year, existing);
  const members = roster.map((m) => ({ ...m, allowed: m.inactive ? [] : conceptsFor(m, terms) }));
  const version = createHash('sha256')
    .update(JSON.stringify([group.id, year, terms, members]))
    .digest('hex');
  return { year, terms, members, initial, version };
}

export function reviewCycle(group: Group, charges: ExistingCharge[], input: unknown) {
  const { year, terms, members, version } = cycleEditor(group, charges);
  const p = input as CyclePlan;
  if (
    !p ||
    typeof p.agasajo !== 'boolean' ||
    (p.agasajo && !terms.agasajo.enabled) ||
    !p.members ||
    typeof p.members !== 'object' ||
    Array.isArray(p.members)
  )
    return null;
  for (const key of ['fee', 'adminFee'] as const) {
    const months = key === 'fee' ? p.feeMonths : p.adminFeeMonths;
    const allowed = terms[key].enabled ? allowedMonths(terms, key) : [];
    if (
      !Array.isArray(months) ||
      new Set(months).size !== months.length ||
      months.some((m) => !allowed.includes(m))
    )
      return null;
  }
  const roster = new Map(members.map((m) => [m.id, m]));
  const selected: Record<string, CycleConcept[]> = {};
  for (const [id, types] of Object.entries(p.members)) {
    const member = roster.get(id);
    if (
      !member ||
      member.inactive ||
      !Array.isArray(types) ||
      new Set(types).size !== types.length ||
      types.some((t) => !member.allowed.includes(t))
    )
      return null;
    selected[id] = types;
  }
  const plan = { members: selected, agasajo: p.agasajo, feeMonths: p.feeMonths, adminFeeMonths: p.adminFeeMonths };
  const payload = cycleChargesPayload(plan, year);
  const summary = summarizePlan(plan, terms, year, charges);
  const { fresh } = plannedItems(plan, terms, year, charges);
  const revision = createHash('sha256')
    .update(JSON.stringify([group.id, year, terms, payload, fresh]))
    .digest('hex');
  const people = new Map<string, number>();
  for (const item of fresh) people.set(item.userId, (people.get(item.userId) ?? 0) + toCents(item.amount));
  return {
    version,
    payload,
    preview: { ...summary, revision, people: [...people].map(([id, cents]) => ({ id, cents })) },
  };
}

export function cycleBalances(
  group: Group,
  charges: (RawCharge & { user_id: string })[],
  now: Date,
  admin: boolean,
) {
  const types = admin ? ['adminFee', 'admin_fee', 'Gestión'] : ['fee', 'Cuota', 'agasajo', 'Agasajo', 'fine'];
  const rows = charges.filter(
    (c) =>
      types.includes(c.type) &&
      c.period?.startsWith(group.cycle_year + '-') &&
      ['pending', 'partial', 'paid'].includes(c.status),
  );
  const names = new Map((group.members ?? []).map((m) => [m.id, formatMemberName(m)]));
  const people = new Map(rows.map((c) => [c.id, c.user_id]));
  const lines = enrichAll(rows, group.modules_config ?? {}, now).map((c) => {
    const member = people.get(c.id)!;
    const fine = c.type === 'fine';
    const base = toCents(c.amountNum);
    const paid =
      c.status === 'paid' ? base : fine ? Math.min(base, toCents(Number(c.paid_amount) || 0)) : toCents(c.paidNum);
    const pending = Math.max(0, base - paid);
    const gift = ['agasajo', 'Agasajo'].includes(c.type);
    return {
      id: c.id,
      member,
      name: names.get(member) || 'Socio sin identificar',
      label: admin
        ? 'Gestión'
        : fine
          ? 'Multa'
          : gift
            ? 'Agasajo'
            : isAdvanceFee(c)
              ? 'Cuota adelantada'
              : 'Cuota',
      period: c.period,
      due: ecuadorDay(c.due_date),
      gift,
      paid: fine ? 0 : paid,
      pending: fine ? 0 : pending,
      fine: fine ? pending : toCents(c.fine),
      finePaid: fine ? paid : toCents(Number(c.fine_amount) || 0),
      settled: admin && c.admin_fee_settled === true,
    };
  });
  return { year: group.cycle_year, today: ecuadorDay(now), lines };
}
