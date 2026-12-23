import { formatMemberName, type MemberNameParts } from './memberName';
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
      id: c.id, type: c.type, label: c.shownLabel ?? CONCEPTS[c.conceptKey].label, day: ecuadorDay(c.due_date), period: c.period,
      base: toCents(c.pendingBase), fine: toCents(c.fine),
    })).sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
}

type Relative = MemberNameParts & { id: string; family_head_id?: string | null };
type PaymentLines = ReturnType<typeof paymentLines>;
type Family = { head: string; people: { id: string; name: string; lines: PaymentLines }[] };

export function paymentFamily(members: Relative[], sender: string, getLines: (id: string) => PaymentLines): Family | undefined {
  const member = members.find(m => m.id === sender);
  if (!member) return;
  const head = member.family_head_id ?? sender;
  if (!members.some(m => m.id === head && !m.family_head_id)) return;
  const people = members.filter(m => m.id !== sender && (m.id === head || m.family_head_id === head))
    .map(m => ({ id: m.id, name: formatMemberName(m), lines: getLines(m.id) }))
    .filter(person => person.lines.length > 0);
  if (people.length) return { head, people };
}

export function paymentBatch(input: unknown, lines: ReturnType<typeof paymentLines>, receipts: PaymentReceipt[],
  groupId: string, member: string, now: Date, family?: Family) {
  if (!input || typeof input !== 'object') return null;
  const { total, items, intakeId, familyHead } = input as { total: number; items: unknown[]; intakeId?: string; familyHead?: string };
  const shared = familyHead !== undefined;
  if (shared && (!family || family.head !== familyHead)) return null;
  const all = lines.map(line => ({ ...line, owner: member }));
  if (shared && family) {
    for (const person of family.people) all.push(...person.lines.map(line => ({ ...line, owner: person.id })));
  }
  if (!Number.isSafeInteger(total) || total < 1 || !Array.isArray(items) || !items.length || items.length > all.length) return null;
  const receipt = receipts.find(r => r.intakeId === intakeId);
  if (intakeId != null && !receipt) return null;
  const parsed = receipt?.parsed;
  if (parsed?.amount != null && toCents(parsed.amount) !== total) return null;
  const pending = new Map(all.map(line => [line.id, line]));
  const charges = [];
  let remaining = total;
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const { id, cents, base, fine } = item as Record<string, number> & { id: string };
    const line = pending.get(id);
    const owner = (item as { owner?: unknown }).owner;
    if (!line || (shared ? line.owner !== owner : owner !== undefined)) return null;
    if (shared && line.owner === member && line.day <= ecuadorDay(now) && cents !== line.base + line.fine) return null;
    if (line.base !== base || line.fine !== fine || !Number.isSafeInteger(cents) || cents < 1
      || cents > base + fine || cents > remaining) return null;
    pending.delete(id);
    remaining -= cents;
    charges.push({ ...(shared ? { expectedOwnerId: line.owner } : {}), id, amount: fromCents(cents), fine: fromCents(Math.max(0, cents - base)),
      expectedBaseCents: base, expectedFineCents: fine });
  }
  if (remaining !== 0) return null;
  if (shared && (!charges.some(c => c.expectedOwnerId !== member)
    || lines.some(line => line.day <= ecuadorDay(now) && pending.has(line.id)))) return null;
  const paidAt = now.toISOString();
  return {
    ...(shared ? { expectedFamilyHeadId: familyHead } : {}),
    groupId, expectedMemberId: member, paidAt, charges, voucherUrl: null,
    notes: JSON.stringify({ recordedAt: paidAt, method: 'manual_allocation', channel: 'mobile' }),
    intakeId: receipt?.intakeId, bankName: parsed?.bankName, transactionId: parsed?.transactionId,
    receiptDate: parsed?.date || undefined, originName: parsed?.originName, originAccount: parsed?.originAccount,
    destinationName: parsed?.destinationName, destinationAccount: parsed?.destinationAccount,
  };
}
