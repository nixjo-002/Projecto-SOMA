import { CONCEPTS, enrichAll, type RawCharge } from './memberFinance';
import { ecuadorDay } from './memberPanel';
import { fromCents, toCents } from '@/utils/money';

export type PaymentReceipt = {
  intakeId: string;
  parsed: { amount: number | null; date?: string; bankName?: string; transactionId?: string;
    originName?: string; originAccount?: string; destinationName?: string; destinationAccount?: string };
};

export function paymentLines(charges: (RawCharge & { user_id: string })[], loans: Parameters<typeof enrichAll>[3],
  config: Record<string, unknown>, member: string, now: Date) {
  return enrichAll(charges.filter(c => c.user_id === member && ['pending', 'partial'].includes(c.status)), config, now, loans)
    .filter(c => c.pendingBase > 0)
    .map(c => ({
      id: c.id, label: c.shownLabel ?? CONCEPTS[c.conceptKey].label, day: ecuadorDay(c.due_date), period: c.period,
      base: toCents(c.pendingBase), fine: toCents(c.fine),
    })).sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
}

export function paymentBatch(input: unknown, lines: ReturnType<typeof paymentLines>, receipts: PaymentReceipt[],
  groupId: string, member: string, now: Date) {
  if (!input || typeof input !== 'object') return null;
  const { total, items, intakeId } = input as { total: number; items: unknown[]; intakeId?: string };
  if (!Number.isSafeInteger(total) || total < 1 || !Array.isArray(items) || !items.length || items.length > lines.length) return null;
  const receipt = receipts.find(r => r.intakeId === intakeId);
  if (intakeId != null && !receipt) return null;
  const parsed = receipt?.parsed;
  if (parsed?.amount != null && toCents(parsed.amount) !== total) return null;
  const pending = new Map(lines.map(line => [line.id, line]));
  const charges = [];
  let remaining = total;
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const { id, cents, base, fine } = item as Record<string, number> & { id: string };
    const line = pending.get(id);
    if (!line || line.base !== base || line.fine !== fine || !Number.isSafeInteger(cents) || cents < 1
      || cents > base + fine || cents > remaining) return null;
    pending.delete(id);
    remaining -= cents;
    charges.push({ id, amount: fromCents(cents), fine: fromCents(Math.max(0, cents - base)),
      expectedBaseCents: base, expectedFineCents: fine });
  }
  if (remaining !== 0) return null;
  const paidAt = now.toISOString();
  return {
    groupId, expectedMemberId: member, paidAt, charges, voucherUrl: null,
    notes: JSON.stringify({ recordedAt: paidAt, method: 'manual_allocation', channel: 'mobile' }),
    intakeId: receipt?.intakeId, bankName: parsed?.bankName, transactionId: parsed?.transactionId,
    receiptDate: parsed?.date || undefined, originName: parsed?.originName, originAccount: parsed?.originAccount,
    destinationName: parsed?.destinationName, destinationAccount: parsed?.destinationAccount,
  };
}
