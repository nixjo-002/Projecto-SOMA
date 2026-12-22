import { ADVANCE_FEE_LABEL, isAdvanceFee } from './advanceFee';
import { CONCEPTS, conceptKeyForCharge } from './memberFinance';
import { ecuadorDay } from './memberPanel';
import { fromCents, toCents } from '../utils/money';

type Charge = { id: string; period: string; type: string; part?: number };
type Allocation = { id: string; charge_id: string; amount: number | string; fine_amount: number | string };
type Payment = Allocation & {
  voucher_id: string; voucher_amount?: number | string; paid_at: string; bank_name?: string; intake_id?: string; manual_photo?: boolean;
};
type ReversalRow = {
  voucher_id: string; amount: string | number | null; own: boolean | null; member_name: string | null;
  member_id?: string; actor_name: string | null; reason: string; local_time: string | null;
};

export function reversalHistory(rows: ReversalRow[], members?: Set<string>) {
  const groups = new Map<string, ReversalRow[]>();
  for (const row of rows) {
    const items = groups.get(row.voucher_id) ?? [];
    items.push(row);
    groups.set(row.voucher_id, items);
  }
  return Array.from(groups, ([id, items]) => {
    const first = items[0];
    const people = items.map(row => ({
      memberId: row.member_id && members?.has(row.member_id) ? row.member_id : undefined,
      name: row.member_name || 'Socio sin identificar', own: row.own === true,
      amount: row.amount == null ? null : fromCents(toCents(row.amount)),
    }));
    const [day, time] = first.local_time?.split(' ') ?? [];
    return {
      id, day, time, actor: first.actor_name || 'Cuenta sin identificar', reason: first.reason,
      total: items.some(row => row.amount == null) ? null
        : fromCents(items.reduce((sum, row) => sum + toCents(row.amount!), 0)),
      people,
    };
  });
}

export type MemberReport = {
  reversals?: ReversalRow[];
  shared?: (Charge & Omit<Allocation, 'charge_id'> & { voucher_id: string; user_id: string })[];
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
export function historyConcept(charge: Omit<Charge, 'id'>) {
  if (isAdvanceFee(charge)) return ADVANCE_FEE_LABEL + ' adelantada';
  if (charge.type === 'extra_savings') return 'Ahorro extra';
  const key = conceptKeyForCharge(charge.type);
  return key === 'fee' && charge.type !== 'fee' ? 'Otro cargo' : CONCEPTS[key].label;
}

export function mobileMemberHistory(report: MemberReport, actions: Decision[], names = new Map<string, string>()) {
  const charges = new Map(report.charges.map(c => [c.id, c]));
  function line(row: Allocation) {
    const charge = charges.get(row.charge_id);
    if (!charge) throw new Error('Falta el cargo de la asignación');
    return { id: row.id, label: historyConcept(charge), period: charge.period,
      amount: fromCents(toCents(row.amount)), fine: fromCents(toCents(row.fine_amount)) };
  }
  const others = new Map<string, Map<string, NonNullable<MemberReport['shared']>>>();
  for (const row of report.shared ?? []) {
    const people = others.get(row.voucher_id) ?? new Map<string, NonNullable<MemberReport['shared']>>();
    const items = people.get(row.user_id) ?? [];
    items.push(row);
    people.set(row.user_id, items);
    others.set(row.voucher_id, people);
  }
  const sum = (rows: { amount: number | string }[]) => rows.reduce((n, r) => n + toCents(r.amount), 0);
  function breakdown(id: string, rows: Payment[]) {
    const people = others.get(id);
    if (!people?.size) return;
    const total = toCents(rows[0].voucher_amount ?? 0);
    const allocated = sum(rows) + Array.from(people.values()).reduce((n, items) => n + sum(items), 0);
    if (allocated !== total) return { unavailable: true };
    return {
      total: fromCents(total),
      people: Array.from(people, ([user, items]) => ({
        name: names.get(user) || 'Socio fuera del listado', total: fromCents(sum(items)),
        lines: items.map(row => ({ id: row.id, label: historyConcept(row), period: row.period,
          amount: fromCents(toCents(row.amount)), fine: fromCents(toCents(row.fine_amount)) })),
      })),
    };
  }
  const vouchers = new Map<string, Payment[]>();
  for (const payment of report.payments) {
    const items = vouchers.get(payment.voucher_id) ?? [];
    items.push(payment);
    vouchers.set(payment.voucher_id, items);
  }
  return {
    reversals: reversalHistory(report.reversals ?? []),
    payments: Array.from(vouchers, ([id, rows]) => ({
      id, day: day(rows[0].paid_at), bank: rows[0].bank_name || null,
      photo: !!(rows[0].manual_photo || rows[0].intake_id),
      // Cada asignación ya incluye su multa. El total del voucher puede incluir a otros socios.
      total: fromCents(sum(rows)), shared: breakdown(id, rows),
      lines: rows.map(line),
    })),
    transfers: report.transfers.map(t => ({ ...line(t), day: day(t.applied_at) })),
    actions: actions.map(a => ({
      id: a.id, day: day(a.performed_at), undone: a.undone_at ? day(a.undone_at) : null,
      label: decisions[a.snapshot?.kind ?? ''] ?? decisions[a.action_type] ?? 'Acción administrativa',
    })),
  };
}

type PaymentLine = Charge & { member: string; name: string | null; amount: number; fine: number };
type CashPayment = {
  id: string; total: string; bank: string | null; reference: string | null; photo: boolean; lines: PaymentLine[];
};

export function cashPaymentDetail(payment: CashPayment, members: Set<string>) {
  const grouped = new Map<string, PaymentLine[]>();
  let remaining = toCents(payment.total);
  for (const line of payment.lines) {
    const amount = toCents(line.amount);
    const fine = toCents(line.fine);
    if (!(amount > 0 && fine >= 0 && fine <= amount)) return null;
    remaining -= amount;
    const rows = grouped.get(line.member) ?? [];
    rows.push(line);
    grouped.set(line.member, rows);
  }
  if (!Number.isSafeInteger(remaining) || remaining < 0) return null;
  const people = Array.from(grouped, ([id, rows]) => ({
    memberId: members.has(id) ? id : undefined, name: rows[0].name || 'Socio sin identificar',
    total: fromCents(rows.reduce((sum, row) => sum + toCents(row.amount), 0)),
    lines: rows.map(row => ({
      id: row.id, label: historyConcept(row), period: row.period,
      amount: fromCents(toCents(row.amount)), fine: fromCents(toCents(row.fine)),
    })),
  }));
  return {
    total: fromCents(toCents(payment.total)), bank: payment.bank, reference: payment.reference, people,
    photoMember: payment.photo ? people.find(person => person.memberId)?.memberId : undefined,
    unassigned: fromCents(remaining),
  };
}
