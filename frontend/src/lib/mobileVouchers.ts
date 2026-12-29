import { historyConcept } from './mobileMemberHistory';
import { toCents, fromCents } from '@/utils/money';

type Voucher = {
  id: string; group_id: string; amount: string | number; date: string; notes?: string;
  transaction_id?: string; bank_name?: string; origin_name?: string; origin_account?: string;
  destination_name?: string;
  allocations: { id: string; charge_id: string; charge_type: string; period: string; member_name: string }[] | null;
};

function regularization(notes?: string) {
  if (!notes) return;
  try {
    const data = JSON.parse(notes);
    if (Array.isArray(data?.regularizationChargeIds) && /^\d{4}-(0[1-9]|1[0-2])$/.test(data.regularizationPeriod))
      return { ids: new Set<string>(data.regularizationChargeIds), period: String(data.regularizationPeriod) };
  } catch {
    // Los comprobantes antiguos también tienen notas de texto libre.
  }
}

export function mobileVouchers(groupId: string, rows: Voucher[]) {
  return rows.filter(row => row.group_id === groupId).map(row => {
    const adjustment = regularization(row.notes);
    const allocations = row.allocations ?? [];
    const lines = allocations.map(a => adjustment?.ids.has(a.charge_id)
      ? { id: a.id, period: adjustment.period, label: 'Regularización de capital', adjusted: true }
      : { id: a.id, period: a.period, label: historyConcept({ type: a.charge_type, period: a.period }) });
    return {
      id: row.id, total: fromCents(toCents(row.amount)), day: row.date.slice(0, 10),
      bank: row.bank_name, reference: row.transaction_id, origin: row.origin_name,
      account: row.origin_account, destination: row.destination_name,
      names: [...new Set(allocations.map(a => a.member_name).filter(Boolean))],
      labels: [...new Set(lines.map(l => l.label))],
      periods: [...new Set(lines.map(l => l.period).filter(Boolean))],
      count: lines.length, adjusted: lines.filter(l => l.adjusted).map(({ id, period }) => ({ id, period })),
    };
  });
}
