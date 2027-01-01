import {
  extraSavingsDepositPayload,
  extraSavingsSettingsPayload,
  externalSalePayload,
  withdrawalActionPayload,
} from './apiPayloads';
import type { GroupBooksResponse, AdminWithdrawal } from './capitalBooks';
import { ecuadorDay } from './memberPanel';

export const capitalWrites = [
  'settings',
  'deposit',
  'approve',
  'reject',
  'deliver',
  'cancel',
  'sales',
  'sell',
  'reverse',
];
type Input = Record<string, unknown>;
const amount = (v: unknown): v is number =>
  typeof v === 'number' && v > 0 && Number.isSafeInteger(Math.round(v * 100)) && Math.round(v * 100) / 100 === v;
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const key = (v: unknown) => /^[a-zA-Z0-9_-]{10,100}$/.test(text(v));
const error = (message = 'Revisa los datos de la operación.', status = 400) => ({ status, data: { message } });
const ok = (data: unknown) => ({ status: 200, data });
export async function mobileCapital(
  group: { id: string; cycle_year: number },
  action: string,
  input: Input,
  fetch: (path: string, options?: RequestInit) => Promise<unknown>,
  admin: boolean,
) {
  const base = '/extra-savings/group/' + group.id + '/';
  const post = async (path: string, body: unknown) => {
    const result = await fetch(path, { method: 'POST', body: JSON.stringify(body) });
    if ((result as { success?: boolean })?.success === false)
      return error('No se pudo guardar. Actualiza el capital.', 409);
    return ok({ success: true });
  };
  if (action === 'settings' && !admin)
    return error('Solo la administración de SOMA puede cambiar estos ajustes.', 403);
  const books = (await fetch('/capital/group/' + group.id)) as GroupBooksResponse;
  if (books.cycleYear !== group.cycle_year) return error('Ciclo no disponible.', 409);
  if (action === 'summary') {
    if (!books.enabled) return ok({ books });
    const [settings, withdrawals, deposits] = await Promise.all(
      ['settings', 'withdrawals', 'deposits'].map((k) => fetch(base + k)),
    );
    if (!settings || !Array.isArray(withdrawals) || !Array.isArray(deposits))
      return error('Información incompleta. Actualiza el capital.', 502);
    return ok({ books, settings, withdrawals, deposits, today: ecuadorDay(new Date()) });
  }
  if (!books.enabled) return error('Las bolsas están desactivadas.', 409);
  if (action !== 'sales' && books.cycleClosed) return error('El cierre ya fue aprobado.', 409);
  if (action === 'settings') {
    const percent = (v: unknown) => v === 0 || (amount(v) && v <= 100);
    if (
      typeof input.enabled !== 'boolean' ||
      typeof input.depositsPaused !== 'boolean' ||
      !amount(input.minDeposit) ||
      input.minDeposit < 1 ||
      input.minDeposit > 100000 ||
      !Number.isInteger(input.lastDepositMonth) ||
      Number(input.lastDepositMonth) < 1 ||
      Number(input.lastDepositMonth) > 12 ||
      !percent(input.targetExtraPercent) ||
      !percent(input.targetAgasajoPercent)
    )
      return error();
    return post(base + 'settings', extraSavingsSettingsPayload(input));
  }
  if (action === 'withdrawals') {
    const { only, after, bucket } = input;
    if (only != null && only !== 'open' && only !== 'closed') return error();
    const query = new URLSearchParams();
    if (after != null || bucket != null) {
      if (!uuid(after) || (bucket !== 'open' && bucket !== 'closed') || (only && only !== bucket)) return error();
      query.set('after', after);
      query.set('bucket', bucket);
    } else if (!only) return error();
    if (only) query.set('only', only);
    const rows = await fetch(base + 'withdrawals?' + query);
    if (!Array.isArray(rows) || rows.some(row => row.id === input.after))
      return error('Actualiza la lista de retiros.', 409);
    return ok(rows);
  }
  if (action === 'deposit') {
    const day = text(input.day);
    if (
      !books.members.some(
        (m) => m.userId === input.userId && m.status && !['suspended', 'settled'].includes(m.status),
      ) ||
      !amount(input.amount) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !day.startsWith(group.cycle_year + '-') ||
      day > ecuadorDay(new Date()) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      return error();
    return post(
      base + 'deposits',
      extraSavingsDepositPayload({
        userId: input.userId,
        amount: input.amount,
        paidAt: day + 'T12:00:00-05:00',
        transactionId: input.transactionId,
        bankName: input.bankName,
      }),
    );
  }
  if (['sales', 'sell', 'reverse'].includes(action)) {
    const venture = books.ventures.find((v) => v.kind === 'activity' && v.id === input.id);
    if (!venture) return error('Actividad no disponible.', 409);
    const path = '/extra-activities/' + venture.id + '/external-sales';
    if (action === 'sales') return ok(await fetch(path));
    if (action === 'sell') {
      if (!amount(input.amount) || !key(input.idempotencyKey) || ('archived' in venture && venture.archived))
        return error();
      return post(
        path,
        externalSalePayload({
          amount: input.amount,
          buyerNote: input.buyerNote,
          idempotencyKey: input.idempotencyKey,
        }),
      );
    }
    const sales = (await fetch(path)) as { id: string; reversed_at: string | null }[];
    const sale = sales.find((s) => s.id === input.saleId && !s.reversed_at);
    if (!sale || !text(input.reason)) return error();
    return post(path + '/' + sale.id + '/reverse', { reason: text(input.reason) });
  }
  if (action !== 'approve' && action !== 'reject' && action !== 'deliver' && action !== 'cancel') return error();
  if (!uuid(input.id)) return error();
  const rows = (await fetch(base + 'withdrawals?id=' + input.id)) as AdminWithdrawal[];
  const row = rows.find((w) => w.id === input.id);
  if (!row || row.status !== (['approve', 'reject'].includes(action) ? 'pending' : 'approved'))
    return error('El retiro cambió. Actualiza el panel.', 409);
  if (action === 'approve' && (!amount(input.amount) || input.amount > row.requested_amount)) return error();
  if (action === 'reject' && !text(input.reason)) return error('Indica el motivo.');
  if (
    action === 'deliver' &&
    (!amount(input.amount) ||
      input.amount > Math.min(row.freeNow, row.remaining ?? 0) ||
      !key(input.idempotencyKey) ||
      !['cash', 'transfer', 'other'].includes(String(input.method)))
  )
    return error('Comprueba el disponible y la forma de entrega.');
  return post(
    base + 'withdrawals/' + row.id + '/' + action,
    withdrawalActionPayload(action, { ...input, deliveredAt: undefined }),
  );
}
