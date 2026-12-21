import { ADVANCE_FEE_LABEL, isAdvanceFee } from './advanceFee';
import { CONCEPTS, conceptKeyForCharge } from './memberFinance';
import { ecuadorDay } from './memberPanel';
import { fromCents, toCents } from '../utils/money';

type Charge = { id: string; period: string; type: string; part?: number };
type Allocation = { id: string; charge_id: string; amount: number | string; fine_amount: number | string };
type Payment = Allocation & {
  voucher_id: string; paid_at: string; bank_name?: string; intake_id?: string; manual_photo?: boolean;
};
export type MemberReport = {
  charges: Charge[];
  payments: Payment[];
  transfers: (Allocation & { applied_at: string })[];
};
type Decision = { id: string; action_type: string; snapshot?: { kind?: string }; performed_at: string; undone_at?: string };
const decisions: Record<string, string> = {
  delete_pending_fees: 'Eliminación de cuotas pendientes',
  waive_interest: 'Condonación de intereses',
  settle_savings: 'Liquidación de ahorros',
  consolidate_loan_capital: 'Consolidación de capital',
  guarantor_charge: 'Cobro al aval',
  pay_with_savings: 'Pago con ahorro',
};
function day(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ecuadorDay(date);
}
function concept(charge: Charge) {
  if (isAdvanceFee(charge)) return ADVANCE_FEE_LABEL + ' adelantada';
  if (charge.type === 'extra_savings') return 'Ahorro extra';
  const key = conceptKeyForCharge(charge.type);
  return key === 'fee' && charge.type !== 'fee' ? 'Otro cargo' : CONCEPTS[key].label;
}

export function mobileMemberHistory(report: MemberReport, actions: Decision[]) {
  const charges = new Map(report.charges.map(c => [c.id, c]));
  function line(row: Allocation) {
    const charge = charges.get(row.charge_id);
    if (!charge) throw new Error('Falta el cargo de la asignación');
    return { id: row.id, label: concept(charge), period: charge.period,
      amount: fromCents(toCents(row.amount)), fine: fromCents(toCents(row.fine_amount)) };
  }
  const vouchers = new Map<string, Payment[]>();
  for (const payment of report.payments) {
    const items = vouchers.get(payment.voucher_id) ?? [];
    items.push(payment);
    vouchers.set(payment.voucher_id, items);
  }
  return {
    payments: Array.from(vouchers, ([id, rows]) => ({
      id, day: day(rows[0].paid_at), bank: rows[0].bank_name || null,
      photo: !!(rows[0].manual_photo || rows[0].intake_id),
      // Cada asignación ya incluye su multa. El total del voucher puede incluir a otros socios.
      total: fromCents(rows.reduce((sum, row) => sum + toCents(row.amount), 0)),
      lines: rows.map(line),
    })),
    transfers: report.transfers.map(t => ({ ...line(t), day: day(t.applied_at) })),
    actions: actions.map(a => ({
      id: a.id, day: day(a.performed_at), undone: a.undone_at ? day(a.undone_at) : null,
      label: decisions[a.snapshot?.kind ?? ''] ?? decisions[a.action_type] ?? 'Acción administrativa',
    })),
  };
}
