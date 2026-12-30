import { createHash } from 'node:crypto';
import { toCents, fromCents } from '@/utils/money';
import type { CashStatementData } from './cashStatement';
import type { CoverageRow } from '@/components/admin/groups/[slug]/ChargeCoverage';
import type { Destinations } from '@/components/admin/groups/[slug]/ReportDestinations';
import type { Movement } from '@/components/admin/groups/[slug]/LiquidityDetailModal';
import { distributeLiquidityPayment } from './liquidityPayment';
import { ecuadorDay } from './memberPanel';

type Report = CashStatementData & {
  physical: number;
  capital: number;
  after: number;
  at: string;
  books: boolean;
  destinations: Destinations;
  chargeCoverage: CoverageRow[];
  transfers: { month: string; amount: string }[];
};
type Group = { id: string; cycle_year: number; loans_enabled?: boolean; modules_config?: Record<string, unknown> };
type Adjustment = { id: string; amount: string; target: string; effective_date: string; description: string };
type Input = Record<string, unknown>;
const revision = (o: unknown) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
const text = (s: unknown) => (typeof s === 'string' ? s.trim() : '');
const money = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) && n !== 0 && Number(n.toFixed(2)) === n ? n : 0;
export const reportRead = ['summary', 'adjustments', 'owners', 'recovery', 'savings'];
export const reportWrite = [
  'movement',
  'simulate',
  'remove-adjustment',
  'assign',
  'preview',
  'repay',
  'undo',
  'remove',
];
export async function mobileReports(
  group: Group,
  action: string,
  input: Input,
  fetch: (path: string, options?: RequestInit) => Promise<unknown>,
) {
  const id = encodeURIComponent(group.id);
  const year = group.cycle_year;
  const base = '/charges/group/' + id;
  const liquidity = '/groups/' + id + '/liquidity/';
  const path = liquidity + 'movements';
  const adjustments = base + '/interest-adjustments';
  const error = (message: string, status = 400) => ({ status, data: { message } });
  const changed = () => error('Los datos cambiaron. Actualiza el reporte antes de continuar.', 409);
  const ok = (data: unknown) => ({ status: 200, data });
  const write = async (url: string, body?: unknown) => {
    const result = await fetch(url, body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'DELETE' });
    if ((result as { success?: boolean })?.success === false) return changed();
    return ok({ success: true });
  };
  if (!Number.isInteger(year)) return error('Ciclo no disponible.', 409);
  if (action === 'summary') {
    const d = (await fetch(base + '/cash-statement/' + year + '?report=1')) as Report;
    if (
      d.year !== year ||
      d.months?.length !== 12 ||
      !Array.isArray(d.entries) ||
      !Array.isArray(d.chargeCoverage) ||
      !Array.isArray(d.transfers) ||
      ![d.physical, d.capital, d.after].every(Number.isFinite)
    )
      return error('Reporte incompleto. Actualiza la consulta.', 502);
    const months = d.months.map((m, i) => {
      const lent = d.entries
        .filter((e) => e.month === m.month && e.kind === 'loan')
        .reduce((n, e) => n - toCents(e.amount), 0);
      const transferred = d.transfers.find((t) => t.month === m.month);
      return {
        ...m,
        month: m.month === year + '-' + String(i + 1).padStart(2, '0') ? m.month : null,
        lent: fromCents(lent),
        transferred: Number(transferred?.amount || 0),
      };
    });
    if (months.some((m) => !m.month || ![m.income, m.outflow, m.opening, m.closing].every(Number.isFinite)))
      return error('Meses del ciclo incompletos.', 502);
    return ok({
      year,
      today: ecuadorDay(d.at),
      physical: d.physical,
      capital: d.capital,
      books: d.books,
      after: d.after,
      months,
      coverage: d.chargeCoverage,
      destinations: d.destinations,
      loans: group.loans_enabled ?? (group.modules_config?.loans as { enabled?: boolean })?.enabled ?? false,
    });
  }
  if (action === 'owners') return ok(await fetch(liquidity + 'owners'));
  if (action === 'savings') return ok(await fetch(liquidity + 'savings-sources'));
  const owner = {
    memberId: input.memberId,
    externalId: input.externalId,
    externalName: text(input.externalName) || undefined,
  };
  const owners = Object.values(owner).filter(Boolean).length;
  const amount = money(input.amount);
  if (action === 'movement' || action === 'simulate') {
    const day = text(input.day),
      description = text(input.description);
    if (
      !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !day.startsWith(year + '-') ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day ||
      !description ||
      !amount
    )
      return error('Revisa el importe, el concepto y la fecha del ciclo.');
    if (action === 'simulate') {
      if (!['planned', 'collected'].includes(String(input.target))) return error('Revisa la simulación.');
      return write(adjustments, { amount, description, target: input.target, effectiveDate: day });
    }
    const recoverable = input.type === 'out' && input.recoverable === true;
    if (
      !['in', 'out'].includes(String(input.type)) ||
      amount < 0 ||
      owners > 1 ||
      (input.type === 'in' && owners) ||
      (recoverable && !owners)
    )
      return error('Revisa el tipo de movimiento y la persona responsable.');
    return write(path, {
      ...owner,
      amount,
      description,
      type: input.type,
      recoverable,
      period: day.slice(0, 7),
      date: day + 'T17:00:00.000Z',
    });
  }
  if (action === 'adjustments' || action === 'remove-adjustment') {
    const rows = (await fetch(adjustments + '?year=' + year)) as Adjustment[];
    if (action === 'adjustments')
      return ok(
        rows.map((r) => ({
          id: r.id,
          target: r.target,
          day: r.effective_date.slice(0, 10),
          amount: Number(r.amount),
          description: r.description,
        })),
      );
    const item = rows.find((r) => r.id === input.id);
    return item ? write(adjustments + '/' + encodeURIComponent(item.id)) : changed();
  }
  const movements = (await fetch(path)) as Movement[];
  const rows = movements.map((m) => ({
    id: m.id,
    day: m.date.slice(0, 10),
    amount: Number(m.amount),
    paid: Number(m.paid_amount),
    out: m.type === 'out',
    recoverable: m.type === 'out' && m.recoverable !== false,
    description: m.description,
    owner: m.owner_id ?? null,
    name: m.owner_name ?? null,
    savings: m.savings_payments?.map((p) => ({ id: p.id, amount: Number(p.amount), name: p.full_name })) ?? [],
  }));
  if (action === 'recovery') return ok(rows);
  const ids = Array.isArray(input.ids) ? input.ids : [];
  const items = rows.filter((r) => ids.includes(r.id));
  if (!items.length || items.length !== ids.length) return changed();
  const token = revision(items.slice().sort((a, b) => a.id.localeCompare(b.id)));
  if (action === 'remove' || action === 'undo') {
    const r = items[0];
    if (items.length !== 1 || input.amount !== r.amount || input.paid !== r.paid) return changed();
    if (action === 'remove' && (r.paid || r.savings.length)) return changed();
    if (action === 'remove') return write('/groups/liquidity/movements/' + encodeURIComponent(r.id));
    const entry = r.savings.find((s) => s.id === input.payment);
    return entry ? write('/groups/liquidity/savings-payments/' + encodeURIComponent(entry.id)) : changed();
  }
  if (items.some((r) => !r.out)) return changed();
  if (action === 'assign') {
    if (owners !== 1 || !Array.isArray(input.before)) return error('Elige una persona.');
    const before = items.map((r) => ({ id: r.id, ownerId: r.owner, paidCents: toCents(r.paid) }));
    if (
      before.some(
        (row) =>
          !(input.before as typeof before).some(
            (b) => b?.id === row.id && b.ownerId === row.ownerId && b.paidCents === row.paidCents,
          ),
      )
    )
      return changed();
    return write(path + '/assign-owner', { ...owner, items: before });
  }
  const expectedOwnerId = items[0].owner;
  if (
    items.some((r) => !r.recoverable || r.owner !== expectedOwnerId || r.paid >= r.amount) ||
    (!expectedOwnerId && items.length > 1) ||
    input.owner !== expectedOwnerId
  )
    return changed();
  if (amount <= 0) return error('Revisa el abono.');
  const plan = distributeLiquidityPayment(
    movements.filter((m) => ids.includes(m.id)),
    amount,
  );
  if (plan.excess > 0) return error('El abono supera el saldo pendiente.');
  const payload = { movementIds: ids, expectedOwnerId, amount, userId: input.userId };
  const key = revision([token, payload, plan]);
  if (action === 'preview') return ok({ ...plan, revision: key });
  if (action !== 'repay' || input.revision !== key) return changed();
  return write(path + (input.userId ? '/pay-with-savings' : '/pay-many'), payload);
}
