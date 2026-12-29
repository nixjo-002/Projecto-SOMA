import { extraSavingsDepositPayload, voluntarySavingsPayload } from './apiPayloads';
import { formatMemberName, type MemberNameParts } from './memberName';
import type { PaymentReceipt } from './mobilePayment';
import { fromCents, toCents } from '@/utils/money';

type Group = {
  cycle_year: number;
  modules_config?: Record<string, unknown>;
  members?: (MemberNameParts & { id: string })[];
};
type Selection = { intakeId?: unknown; day?: unknown; cents?: unknown; kind?: unknown };

export function depositOptions(group: Group) {
  const extra = group.modules_config?.extraSavings as
    { enabled?: boolean; minDeposit?: number; depositsPaused?: boolean; lastDepositMonth?: number } | undefined;
  const fees = group.modules_config?.fees as { enabled?: boolean; skipDecember?: boolean } | undefined;
  const extraMin = extra?.enabled === true && !extra.depositsPaused ? toCents(extra.minDeposit ?? 20) : undefined;
  const extraUntil =
    extraMin === undefined
      ? undefined
      : group.cycle_year + '-' + String(extra?.lastDepositMonth ?? 11).padStart(2, '0');
  const december = fees?.enabled !== false && fees?.skipDecember === true;
  return december || extraMin !== undefined
    ? { year: group.cycle_year, december, extraMin, extraUntil }
    : undefined;
}

export function receiptDeposit(group: Group, userId: string, receipts: PaymentReceipt[], input: Selection) {
  const options = depositOptions(group);
  const receipt = receipts.find((r) => r.intakeId === input?.intakeId);
  if (!options || !receipt) return null;
  const { day, cents, kind } = input;
  if (
    typeof cents !== 'number' ||
    !Number.isSafeInteger(cents) ||
    cents <= 0 ||
    (receipt.parsed.amount != null && toCents(receipt.parsed.amount) !== cents) ||
    typeof day !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(day)
  )
    return null;
  const instant = new Date(day + 'T12:00:00-05:00');
  if (!Number.isFinite(instant.getTime()) || !instant.toISOString().startsWith(day)) return null;
  const fields = {
    userId,
    amount: fromCents(cents),
    intakeId: receipt.intakeId,
    paidAt: instant.toISOString(),
    receiptDate: receipt.parsed.date,
    transactionId: receipt.parsed.transactionId,
    bankName: receipt.parsed.bankName,
  };
  if (
    kind === 'extra' &&
    options.extraMin !== undefined &&
    cents >= options.extraMin &&
    options.extraUntil &&
    day.startsWith(options.year + '-') &&
    day.slice(0, 7) <= options.extraUntil
  )
    return extraSavingsDepositPayload(fields);
  if (kind === 'december' && options.december && day.startsWith(options.year + '-12-'))
    return voluntarySavingsPayload(fields);
  return null;
}

type SavingsAction = {
  id: string;
  performed_at: string;
  undone_at?: string | null;
  snapshot?: {
    kind?: string;
    sourceUserId?: string;
    chargeChanges?: { paidAmountAfter: number; paidAmountBefore: number }[];
  };
};
export function savingsActions(group: Group, actions: SavingsAction[]) {
  return actions
    .filter((a) => a.snapshot?.kind === 'pay_with_savings')
    .map((a) => {
      const person = group.members?.find((m) => m.id === a.snapshot?.sourceUserId);
      return {
        id: a.id,
        undone: !!a.undone_at,
        date: a.performed_at,
        name: person ? formatMemberName(person) : 'Ahorro del socio',
        cents: (a.snapshot?.chargeChanges ?? []).reduce(
          (n, c) => n + toCents(c.paidAmountAfter) - toCents(c.paidAmountBefore),
          0,
        ),
      };
    });
}
