import { createHash } from 'node:crypto';
import { formatMemberName, type MemberNameParts } from './memberName';
import { enrichAll, type RawCharge } from './memberFinance';
import { ecuadorDay } from './memberPanel';
import { toCents } from '@/utils/money';
import type { FundingPreview } from './capitalBooks';

type Group = {
  id: string;
  cycle_year: number;
  capital_books?: boolean;
  modules_config?: Record<string, unknown>;
  members?: (MemberNameParts & { id: string; status: string; is_soma?: boolean })[];
};
type Assignment = { memberId: string; quantity: number; pricePerUnit: number };
type Activity = {
  id: string;
  name: string;
  unit_label: string;
  term_months: number;
  payment_deadline_day: number;
  investment_cost: string;
  status: string;
  assignments: Assignment[];
};
type Charge = RawCharge & { user_id: string; activity_id?: string };
type Fetcher = (path: string, options?: RequestInit) => Promise<unknown>;
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const label = (v: unknown, max: number) => (typeof v === 'string' && v.trim().length <= max ? v.trim() : '');
const decimal = (v: unknown) => typeof v === 'number' && v > 0 && v <= 9999999 && Number(v.toFixed(2)) === v;

export async function mobileActivities(
  group: Group,
  action: string,
  input: Record<string, unknown>,
  fetch: Fetcher,
) {
  const error = (message: string, status = 400) => ({ status, data: { message } });
  const ok = (data: unknown) => ({ status: 200, data });
  if (!(group.modules_config?.extraActivity as { enabled?: boolean })?.enabled)
    return error('Actividades está desactivado en este grupo.', 403);
  const id = encodeURIComponent(group.id);
  const base = '/extra-activities';
  const activities = (await fetch(base + '/group/' + id)) as Activity[];
  const name = label(input.name, 100),
    unitLabel = label(input.unitLabel, 50);
  const target = activities.find((a) => a.id === input.id);
  if (action === 'rename' || action === 'archive') {
    if (
      !target ||
      target.status === 'archived' ||
      input.revision !== digest([target.name, target.unit_label, target.status])
    )
      return error('La actividad cambió. Actualiza el historial.', 409);
    const path = base + '/' + encodeURIComponent(target.id);
    if (action === 'archive') return ok(await fetch(path, { method: 'DELETE' }));
    if (!name || !unitLabel) return error('Revisa el nombre y la unidad.');
    return ok(
      await fetch(path, {
        method: 'PATCH',
        body: JSON.stringify({
          groupId: group.id,
          name,
          unitLabel,
          termMonths: Number(target.term_months),
          paymentDeadlineDay: Number(target.payment_deadline_day),
          investmentCost: Number(target.investment_cost),
          assignments: target.assignments
            .filter((a) => a.memberId)
            .map((a) => ({
              memberId: a.memberId,
              quantity: Number(a.quantity),
              pricePerUnit: Number(a.pricePerUnit),
            })),
        }),
      }),
    );
  }
  const clock = (await fetch('/time')) as { systemTime: string };
  const today = ecuadorDay(clock.systemTime),
    year = group.cycle_year,
    month = Number(today.slice(5, 7));
  const months = Number(today.slice(0, 4)) === year ? 12 - month : 0;
  const members = (group.members ?? [])
    .filter((m) => !['suspended', 'settled'].includes(m.status))
    .map((m) => ({ id: m.id, name: formatMemberName(m) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (action === 'list') {
    const charges = (await fetch('/charges/group/' + id)) as Charge[];
    const rows = charges.filter(
      (c) => c.type === 'extra_activity' && ['pending', 'partial', 'paid'].includes(c.status),
    );
    const names = new Map(group.members?.map((m) => [m.id, formatMemberName(m)]));
    const known = new Set(activities.map((a) => a.id));
    const lines = enrichAll(rows, group.modules_config ?? {}, new Date(clock.systemTime)).map((c, index) => {
      const raw = rows[index];
      const paid = c.status === 'paid' ? toCents(c.amountNum) : toCents(c.paidNum);
      return {
        id: c.id,
        activity: raw.activity_id && known.has(raw.activity_id) ? raw.activity_id : null,
        member: raw.user_id,
        name: names.get(raw.user_id) || 'Socio fuera del listado',
        due: ecuadorDay(c.due_date),
        paid,
        pending: Math.max(0, toCents(c.amountNum) - paid),
        fine: toCents(c.fine),
        finePaid: toCents(Number(c.fine_amount) || 0),
      };
    });
    return ok({
      today,
      year,
      months,
      members,
      lines,
      activities: activities.map((a) => ({
        id: a.id,
        name: a.name,
        unit: a.unit_label,
        cost: Number(a.investment_cost),
        archived: a.status === 'archived',
        revision: digest([a.name, a.unit_label, a.status]),
        assignments: a.assignments
          .filter((x) => x.memberId)
          .map((x) => ({ member: x.memberId, quantity: Number(x.quantity), price: Number(x.pricePerUnit) })),
      })),
    });
  }
  const { termMonths, paymentDeadlineDay, investmentCost } = input;
  if (
    !name ||
    !unitLabel ||
    typeof termMonths !== 'number' ||
    !Number.isInteger(termMonths) ||
    termMonths < 1 ||
    termMonths > months ||
    typeof paymentDeadlineDay !== 'number' ||
    !Number.isInteger(paymentDeadlineDay) ||
    paymentDeadlineDay < 1 ||
    paymentDeadlineDay > 31 ||
    typeof investmentCost !== 'number' ||
    (investmentCost !== 0 && !decimal(investmentCost))
  )
    return error('Revisa los datos y el plazo dentro del ciclo.');
  const ids = new Set(members.map((m) => m.id));
  const assignments: Assignment[] = [];
  if (!Array.isArray(input.assignments) || !input.assignments.length) return error('Selecciona los socios.');
  for (const a of input.assignments) {
    if (
      !a ||
      !ids.delete(a.memberId) ||
      !decimal(a.quantity) ||
      !decimal(a.pricePerUnit) ||
      Number((a.quantity * a.pricePerUnit).toFixed(2)) <= 0
    )
      return error('Revisa los socios, cantidades y precios.');
    assignments.push({ memberId: a.memberId, quantity: a.quantity, pricePerUnit: a.pricePerUnit });
  }
  let available: number | null = null;
  let funding: FundingPreview['rows'] = [];
  if (investmentCost > 0) {
    const summary = (await fetch(
      group.capital_books ? '/capital/group/' + id : '/charges/group/' + id + '/metrics/' + today.slice(0, 7),
    )) as { cash: number; global?: { physicalCash: number } };
    available = (group.capital_books ? summary.cash : summary.global?.physicalCash) ?? null;
    if (available === null || !Number.isFinite(available) || investmentCost > available)
      return error('La inversión supera el capital disponible.');
    if (group.capital_books) {
      const preview = (await fetch(
        '/capital/group/' + id + '/funding-preview?amount=' + investmentCost.toFixed(2),
      )) as FundingPreview;
      if (!preview.enabled || preview.rows.reduce((n, r) => n + toCents(r.amount), 0) !== toCents(investmentCost))
        return error('Revisa el capital disponible.', 409);
      funding = preview.rows;
    }
  }
  const payload = {
    groupId: group.id,
    name,
    unitLabel,
    termMonths,
    paymentDeadlineDay,
    investmentCost,
    assignments,
  };
  const revision = digest([payload, today, available, funding, activities.map((a) => a.id).sort()]);
  if (action === 'create') {
    if (input.revision !== revision) return error('La actividad o el capital cambiaron. Vuelve a revisar.', 409);
    return ok(
      await fetch(base, { method: 'POST', body: JSON.stringify({ ...payload, simulatedDate: clock.systemTime }) }),
    );
  }
  const end = month + termMonths;
  const day = Math.min(paymentDeadlineDay, new Date(Date.UTC(year, end, 0)).getUTCDate());
  const amounts = assignments.map((a) => toCents(Number((a.quantity * a.pricePerUnit).toFixed(2))));
  return ok({
    revision,
    available,
    funding: funding.map((r) => ({ name: r.name, bucket: r.bucketLabel, amount: r.amount })),
    due: new Date(Date.UTC(year, end - 1, day)).toISOString().slice(0, 10),
    amounts,
    total: amounts.reduce((sum, v) => sum + v, 0),
  });
}
