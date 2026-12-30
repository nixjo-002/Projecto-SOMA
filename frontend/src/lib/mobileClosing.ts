import { createHash, randomUUID } from 'node:crypto';
import type { Fee, GroupConfig, LoanRecord, Member } from '@/app/admin/groups/[slug]/types';
import type { Closeout } from '@/components/admin/groups/[slug]/annual-closeout/closeoutShared';
import {
  buildPayableCharges,
  computeMemberSuspension,
  PAYABLE_TYPE_LABELS,
} from '@/components/admin/groups/[slug]/suspension/suspensionModel';
import { buildMemberLedgers, cycleNextStep, type DistributionReport } from './annualCycle';
import { manualCheck, rewardsPayload, type RewardMode } from './closeoutCapital';
import { ecuadorDay } from './memberPanel';
import { formatMemberName } from './memberName';
import { roundMoney } from '@/utils/money';

type Data = Record<string, unknown>;
type Group = { id: string; cycle_year: number; members?: { id: string }[]; modules_config?: Data };
type Fetch = (path: string, init?: RequestInit) => Promise<unknown>;
const ok = (data: unknown) => ({ status: 200, data });
const bad = (message = 'Revisa la selección.', status = 400) => ({ status, data: { message } });
const stale = () => bad('Los valores cambiaron. Actualiza y revisa de nuevo.', 409);
const hash = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const uuid = (x: unknown): x is string =>
  typeof x === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(x);
const ids = (x: unknown): x is string[] => Array.isArray(x) && x.every(uuid) && new Set(x).size === x.length;
const text = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
const amount = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x > 0 && roundMoney(x) === x;
const post = (body: object, method = 'POST') => ({ method, body: JSON.stringify(body) });
const individual = [
  'member',
  'settle-preview',
  'settle',
  'omit',
  'waive',
  'consolidate',
  'undo',
  'report',
  'aval-preview',
  'aval',
];
export const closingActions = [
  ...individual,
  'annual',
  'agasajo',
  'coverage',
  'rewards',
  'freeze',
  'example',
  'payout-preview',
  'payout',
  'reverse',
  'retry',
  'fund-charges',
  'fund-preview',
  'fund',
  'notify',
];
export async function mobileClosing(g: Group, a: string, x: Data, fetch: Fetch, admin: boolean) {
  if (!closingActions.includes(a) || !Number.isInteger(g.cycle_year)) return bad();
  if (!admin && ['retry', 'report', 'notify', 'aval', 'aval-preview'].includes(a))
    return bad('Solo para la administración de SOMA.', 403);
  const year = g.cycle_year;
  const base = '/charges/group/' + g.id;
  const root = base + '/closeout/' + year;
  const id = x.id;
  if (individual.includes(a)) return member(g, a, x, fetch, base);
  const data = (await fetch(root)) as Closeout;
  if (data.year !== year || !Array.isArray(data.members)) return stale();
  const frozen = data.status === 'frozen';
  const find = (uid: unknown) => data.members.find((m) => m.userId === uid);
  const m = find(id);
  const version = hash([
    year,
    data.status,
    data.mode,
    [...data.selectedUserIds].sort(),
    data.cashAvailable,
    data.capital,
    data.members
      .map((m) => [
        m.userId,
        m.feeRefund,
        m.interestRefund,
        m.agasajoRefund,
        m.extraRefund,
        m.rewardAmount,
        m.recoveryAmount,
        m.remaining,
        m.paid,
        m.outstandingDebt,
      ])
      .sort(),
  ]);
  if (a === 'annual') {
    const report = (await fetch(base + '/distribution/' + year)) as DistributionReport;
    if (report.year !== year) return stale();
    const allowed = ecuadorDay(new Date()) >= year + '-12-01';
    const ledgers = buildMemberLedgers(data, report.current);
    const future = new Map(report.future.distribution.map((d) => [d.userId, d.payout]));
    return ok({
      year,
      key: randomUUID(),
      status: data.status,
      mode: data.mode,
      selected: data.selectedUserIds,
      version,
      cash: data.cashAvailable,
      totals: data.totals,
      capital: data.capital,
      next: cycleNextStep(data, { year, configChanged: false, freezeAllowed: allowed }),
      allowed: allowed && !!ledgers.length && !data.capital?.rewards.error && !data.capital?.openWithdrawals,
      interest: {
        current: report.current.totalInterest,
        future: report.future.totalInterest,
        fee: report.current.feeFund,
        agasajo: report.current.agasajoFund,
      },
      members: ledgers.map((row) => ({
        id: row.userId,
        name: row.fullName,
        status: row.status,
        fee: row.feeRefund,
        interest: row.interestRefund,
        agasajo: row.agasajoRefund,
        eligible: row.agasajoEligible,
        extra: row.extraRefund,
        reward: row.rewardAmount,
        recovery: row.recoveryAmount,
        used: row.savingsUsed,
        total: row.entitlement,
        paid: row.paid,
        remaining: row.remaining,
        overpaid: row.overpaid,
        debt: row.outstandingDebt,
        story: row.story?.steps,
        drift: row.interestDrift,
        future: future.get(row.userId),
        debited: find(row.userId)?.fundDebited,
        phone: !!find(row.userId)?.phone,
      })),
      payouts: data.payouts.map((p) => ({
        id: p.id,
        userId: p.userId,
        name: p.fullName,
        amount: p.amount,
        method: p.method,
        reference: p.reference,
        date: p.paidAt,
        reversed: p.reversedAt,
        reason: p.reversalReason,
        notification: p.notificationStatus,
        proof: !!p.proofId,
        beneficiary: p.beneficiaryName,
        items: p.fundItems,
      })),
    });
  }
  if (x.version !== version) return stale();
  const send = async (path: string, body: object, method = 'POST') => {
    const r = (await fetch(root + path, post(body, method))) as {
      success?: boolean;
      id?: string;
      queued?: number;
    };
    return r?.success === false ? stale() : ok({ success: true, queued: r?.queued });
  };
  if (!frozen && a === 'freeze') return send('/freeze', {});
  if (!frozen && a === 'agasajo') {
    if (
      !['none', 'all', 'selected'].includes(text(x.mode)) ||
      !ids(x.users) ||
      x.users.some((u) => !find(u)) ||
      (x.mode === 'selected' && !x.users.length)
    )
      return bad();
    return send('/agasajo', { mode: x.mode, userIds: x.mode === 'selected' ? x.users : [] }, 'PATCH');
  }
  if (!frozen && data.capital && a === 'coverage') {
    const values = x.values as Data;
    if (!values || typeof values !== 'object') return bad();
    const coverage = data.capital.ventures.map((v) => ({ key: v.key, amount: values[v.key] ?? v.covered }));
    if (
      coverage.some(
        (c, i) => c.amount !== 0 && (!amount(c.amount) || c.amount > data.capital!.ventures[i].coverable),
      )
    )
      return bad();
    return send('/coverage', { coverage }, 'PUT');
  }
  if (!frozen && data.capital && a === 'rewards') {
    const mode = text(x.mode) as RewardMode;
    const values = x.values as Record<string, number>;
    if (
      !['equal', 'proportional', 'manual_percent', 'manual_amount'].includes(mode) ||
      !ids(x.users) ||
      !values ||
      x.users.some((u) => !find(u) || (mode.startsWith('manual') && !amount(values[u])))
    )
      return bad();
    const check = manualCheck(mode, x.users, values, data.capital.pool);
    return check.ok ? send('/rewards', rewardsPayload(mode, x.users, values), 'PUT') : bad(check.text);
  }
  if (['reverse', 'retry', 'notify'].includes(a)) {
    const p = data.payouts.find((p) => p.id === x.payoutId);
    if (!frozen || !p || !uuid(p.id) || p.reversedAt) return stale();
    if (a === 'notify' && p.method === 'fund') return send('/fund/debits/' + p.id + '/notify', {});
    if (a === 'retry' && p.method !== 'fund' && p.notificationStatus === 'failed')
      return send('/payouts/' + p.id + '/retry-notification', {});
    if (a === 'reverse' && text(x.reason) && x.restored === true)
      return send('/payouts/' + p.id + '/reverse', { reason: text(x.reason), cashRestored: true });
    return bad();
  }
  if (!m || !uuid(id) || (!frozen && a !== 'example')) return bad();
  if (a === 'fund-charges') return ok(await fetch(root + '/fund/charges/' + id));
  if (!uuid(x.key)) return bad();
  if (a === 'fund' || a === 'fund-preview') {
    if (!ids(x.charges) || !x.charges.length || !uuid(x.to) || !find(x.to)) return bad();
    const body = { userId: id, beneficiaryUserId: x.to, chargeIds: x.charges, idempotencyKey: x.key };
    const plan = (await fetch(root + '/fund/debits', post({ ...body, preview: true }))) as Data;
    if (a === 'fund-preview') return ok({ ...plan, revision: hash([body, plan]) });
    if (x.revision !== hash([body, plan])) return stale();
    return send('/fund/debits', body);
  }
  if (!['example', 'payout-preview', 'payout'].includes(a)) return bad();
  const sample = a === 'example';
  const method = sample ? 'cash' : text(x.method);
  const paidAt = text(x.at);
  const value = sample ? m.remaining : x.amount;
  const reference = sample ? 'EJEMPLO' : text(x.reference);
  if (
    !amount(value) ||
    value > m.remaining ||
    !['cash', 'transfer', 'other'].includes(method) ||
    !Number.isFinite(Date.parse(paidAt)) ||
    (!reference && method !== 'transfer')
  )
    return bad('Revisa el importe y la referencia.');
  const body = {
    userId: id,
    amount: value,
    paidAt,
    method,
    reference,
    idempotencyKey: x.key,
    debtReviewed: x.reviewed === true,
    hasProof: method === 'transfer',
  };
  const plan = (await fetch(root + '/payouts/preview', post(body))) as Data;
  const revision = hash(body);
  if (a !== 'payout') return ok({ ...plan, revision });
  if (x.revision !== revision || value > data.cashAvailable || (m.outstandingDebt > 0 && !body.debtReviewed))
    return stale();
  if (method !== 'transfer') return send('/payouts', body);
  const file = x.file as Data;
  if (
    !file ||
    !['image/png', 'image/jpeg', 'application/pdf'].includes(text(file.mimeType)) ||
    !text(file.contentBase64)
  )
    return bad('Adjunta el comprobante.');
  const proof = (await fetch(
    root + '/proofs',
    post({ userId: id, fileName: file.fileName, mimeType: file.mimeType, contentBase64: file.contentBase64 }),
  )) as Data;
  if (!uuid(proof.id)) return bad('No se pudo adjuntar el comprobante.');
  return send('/payouts', { ...body, proofId: proof.id });
}
async function member(g: Group, a: string, x: Data, fetch: Fetch, base: string) {
  const id = x.id;
  const members = (g.members ?? []) as Member[];
  const person = members.find((m) => m.id === id);
  if (!uuid(id) || !person) return bad();
  const path = base + '/member/' + id;
  const group = '/groups/' + g.id + '/members/' + id;
  if (a === 'report') return ok(await fetch(path + '/send-closure-report', post({})));
  if (a === 'aval-preview' || a === 'aval') {
    const route = group + '/guarantor-charge';
    const plan = await fetch(route, post({ preview: true }));
    if (a === 'aval-preview') return ok({ plan, revision: hash(plan) });
    if (!plan || x.revision !== hash(plan)) return stale();
    return ok(await fetch(route, post({ preview: false })));
  }
  const day = text(x.day) || ecuadorDay(((await fetch('/time')) as { systemTime: string }).systemTime);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return bad('Fecha de corte inválida.');
  const asOfDate = day + 'T12:00:00-05:00';
  const [fees, loans, log] = (await Promise.all([
    fetch(base),
    fetch('/loans/group/' + g.id),
    fetch(path + '/actions'),
  ])) as [Fee[], LoanRecord[], { id: string; action_type: string; performed_at: string; undone_at: string }[]];
  const config = (g.modules_config ?? {}) as GroupConfig;
  const now = new Date(asOfDate);
  const rows = buildPayableCharges([person], fees, loans, config, now).filter((c) => c.owed > 0);
  const version = hash([id, day, rows, log.map((l) => [l.id, l.undone_at])]);
  if (a === 'member') {
    const summary = computeMemberSuspension(person, fees, loans, config, now);
    const failures = (await fetch(base + '/failed-months')) as {
      members: { userId: string; months: unknown[] }[];
    };
    return ok({
      version,
      day,
      name: formatMemberName(person),
      status: person.status,
      fee: summary.fee.favor,
      agasajo: summary.agasajo.favor,
      paidFines: summary.finesPaid,
      months: failures.members.find((m) => m.userId === id)?.months ?? [],
      charges: rows.map((c) => ({
        id: c.id,
        type: c.type,
        label: PAYABLE_TYPE_LABELS[c.type],
        period: c.displayLabel,
        day: c.due_date ? ecuadorDay(c.due_date) : '',
        amount: roundMoney(c.owed),
        fine: roundMoney(c.fine),
        loan: fees.find((f) => f.id === c.id)?.loan_id,
      })),
      history: log.map((l) => ({ id: l.id, type: l.action_type, at: l.performed_at, undone: !!l.undone_at })),
      people: members.filter((m) => m.id !== id).map((m) => ({ id: m.id, name: formatMemberName(m) })),
    });
  }
  if (x.version !== version) return stale();
  if (a === 'undo' && uuid(x.action) && log.some((l) => l.id === x.action && !l.undone_at))
    return ok(await fetch(path + '/actions/' + x.action + '/undo', post({})));
  const chargeIds = x.charges;
  if (!ids(chargeIds) || !chargeIds.length || chargeIds.some((k) => !rows.some((c) => c.id === k))) return bad();
  const chosen = rows.filter((c) => chargeIds.includes(c.id));
  if (a === 'omit' && chosen.every((c) => ['fee', 'agasajo', 'adminFee'].includes(c.type)))
    return ok(await fetch(path + '/pending-fees', post({ asOfDate, chargeIds }, 'DELETE')));
  if (
    (a === 'waive' || a === 'consolidate') &&
    uuid(x.loan) &&
    loans.some((l) => l.user_id === id && l.id === x.loan) &&
    chosen.every(
      (c) =>
        fees.find((f) => f.id === c.id)?.loan_id === x.loan &&
        c.type === (a === 'waive' ? 'loan_interest' : 'loan_capital'),
    )
  ) {
    return ok(
      await fetch(
        '/loans/' + x.loan + (a === 'waive' ? '/waive-interest' : '/consolidate-capital'),
        post(a === 'waive' ? { chargeIds } : { asOfDate }),
      ),
    );
  }
  if (
    !['settle-preview', 'settle'].includes(a) ||
    !ids(x.people) ||
    x.people.includes(id) ||
    x.people.some((k) => !members.some((m) => m.id === k))
  )
    return bad();
  return ok(
    await fetch(
      path + '/reviewed-settlement',
      post({
        step: a === 'settle' ? 'confirm' : 'preview',
        asOfDate,
        chargeIds,
        linkedUserIds: [id, ...x.people],
        revision: a === 'settle' ? x.revision : undefined,
      }),
    ),
  );
}
