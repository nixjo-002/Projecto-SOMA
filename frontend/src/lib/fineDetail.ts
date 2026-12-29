import { CONCEPTS, enrichCharge, type RawCharge } from './memberFinance';
import { fineSteps } from './fineSteps';
import { ecuadorDay } from './memberPanel';
import { roundMoney } from '@/utils/money';

export function fineBalance(c: ReturnType<typeof enrichCharge>) {
  const registered = c.type === 'fine';
  const paid = registered ? c.paidNum : roundMoney(Number(c.fine_amount) || 0);
  const pending = registered ? (c.liveStatus === 'paid' ? 0 : c.pendingBase) : c.fine;
  return { registered, paid, pending };
}

export function fineDetail(charge: RawCharge, config: Record<string, unknown>, now: Date,
  loans: Parameters<typeof enrichCharge>[3] = []) {
  const c = enrichCharge(charge, config, now, loans);
  const balance = fineBalance(c);
  if (!(balance.paid > 0 || balance.pending > 0)) return null;
  return {
    ...balance, id: c.id, period: c.period, label: CONCEPTS[c.conceptKey].label,
    due: ecuadorDay(c.due_date), days: c.daysOverdue, steps: fineSteps([c], config),
  };
}

export type FineDetail = NonNullable<ReturnType<typeof fineDetail>>;
