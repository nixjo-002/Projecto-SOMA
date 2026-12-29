import { describe, expect, it } from 'vitest';
import { buildCashView } from './mobileCashView';
import { buildDueSummary } from './memberPanel';
import { enrichAll, type RawCharge } from './memberFinance';

const config = {
  fees: { enabled: true, amount: 20, paymentDayOfMonth: 15, fineType: 'step_cumulative', fineInitialPercentage: 10, fineDailyPercentageStep: 1 },
  loans: { enabled: true, interestRate: 5, maxAmount: 500, fineType: 'daily_simple', fineDailyPercentage: 2.5 },
};
const now = new Date('2026-11-24T17:00:00Z');
const due = (m: string) => `2026-${m}-16T04:59:59.999Z`;
const charge = (id: string, user: string, type: string, m: string, amount: number, paid = 0): RawCharge & { user_id: string } => ({
  id, user_id: user, type, amount, paid_amount: paid, fine_amount: 0, status: paid >= amount ? 'paid' : paid > 0 ? 'partial' : 'pending',
  due_date: due(m), period: `2026-${m}`,
});
const group = { id: 'g', name: 'Grupo 2026', slug: 'grupo-2026', cycleYear: 2026 };
const members = [
  { id: 'a', first_name: 'Ana', last_name: 'Zambrano', status: 'active' },
  { id: 'b', first_name: 'Beto', last_name: 'Alava', status: 'active' },
  { id: 'c', first_name: 'Carla', last_name: 'Bravo', status: 'suspended' },
  { id: 'd', first_name: 'Dario', last_name: 'Cedeño', status: 'active' },
];
const charges = [
  charge('a11', 'a', 'fee', '11', 20),
  charge('a12', 'a', 'fee', '12', 20),
  charge('b10', 'b', 'fee', '10', 20),
  charge('b11', 'b', 'fee', '11', 20, 5),
  charge('c12', 'c', 'fee', '12', 20),
  charge('d11', 'd', 'fee', '11', 20, 20),
  charge('dl', 'd', 'loan_capital', '12', 100),
];

describe('buildCashView', () => {
  const view = buildCashView({ group, config, members, charges, loans: [], now });

  it('agrupa la multa de suspensión en el mes del cargo aunque venza después', () => {
    const fine = { ...charge('f', 'a', 'fine', '06', 14, 14), period: '2026-06-multa-fee', due_date: due('07') };
    const cash = buildCashView({ group, config, members, charges: [fine], loans: [], now });
    expect(cash.months[5].applied).toBe(14);
    expect(cash.months[6].applied).toBe(0);
    expect(cash.members.find(m => m.id === 'a')?.periods['2026-06'].applied).toBe(14);
    expect(cash.members.find(m => m.id === 'a')?.periods['2026-06'].finePaid).toBe(14);
    expect(fine.period).toBe('2026-06-multa-fee');
  });

  it('mantiene el avatar de cada socio al ordenar los cobros', () => {
    const roster = members.map(m => ({ ...m, avatar: m.id === 'a' ? 'buho' : null }));
    const cash = buildCashView({ group, config, members: roster, charges, loans: [], now });
    expect(cash.members.find(m => m.id === 'a')?.avatar).toBe('buho');
    expect(cash.members.find(m => m.id === 'b')?.avatar).toBeUndefined();
  });

  it('gives each member exactly what their own panel shows', () => {
    for (const row of view.members) {
      const own = buildDueSummary(enrichAll(charges.filter((c) => c.user_id === row.id), config, now));
      expect(row.overdueTotal).toBe(own.overdueTotal);
      expect(row.total).toBe(own.total);
    }
  });

  it('puts overdue first (largest debt first), then upcoming, with full names', () => {
    expect(view.members.map((m) => m.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(view.members[0].name).toBe('Alava - Beto');
    expect(view.members.map((m) => m.state)).toEqual(['overdue', 'overdue', 'due', 'due']);
    expect(view.members[2].status).toBe('suspended');
  });

  it('adds up the totals and the loan still owed', () => {
    const overdue = view.members.filter((m) => m.state === 'overdue');
    expect(view.totals.overdueMembers).toBe(2);
    expect(view.totals.overdueTotal).toBeCloseTo(overdue.reduce((s, m) => s + m.overdueTotal, 0), 2);
    expect(view.totals.members).toBe(4);
    expect(view.members.find((m) => m.id === 'd')?.loanLeft).toBe(100);
  });
});

it('aplica los pagos de diciembre al periodo del cargo sin adelantar la cuota de febrero', () => {
  const paid_at = '2026-12-29T02:00:00Z';
  const entry = (id: string, m: string, amount: number, paid: number, type = 'fee') => ({
    ...charge(id, 'a', type, m, amount, paid),
    period: '2027-' + m, due_date: '2027-' + m + '-16T04:59:59Z', paid_at: paid ? paid_at : null,
  });
  const cash = buildCashView({
    group: { ...group, cycleYear: 2027 }, config, members, loans: [], now: new Date(paid_at),
    charges: [
      entry('1', '01', 20, 20), { ...entry('2', '01', 20, 20), part: 1 },
      entry('3', '01', .5, .5, 'adminFee'), entry('4', '02', .5, .5, 'adminFee'),
      entry('5', '02', 20, 0), charge('other', 'a', 'fee', '12', 12, 12),
    ],
  });
  expect(cash.months).toHaveLength(12);
  expect(cash.months[0]).toEqual({ period: '2027-01', applied: 40.5, pending: 0, complete: 1, partial: 0, assigned: 1 });
  expect(cash.months[1]).toMatchObject({ applied: .5, pending: 20, complete: 0, partial: 1 });
  expect(cash.months[11].assigned).toBe(0);
  const row = cash.members.find(m => m.id === 'a')!;
  expect(row.periods['2027-01'].lastDay).toBe('2026-12-28');
  expect(row.periods['2027-02'].adminApplied).toBe(.5);
  expect(row.next?.dueDay).toBe('2027-02-15');
});

it('incluye multas cobradas una vez y mantiene el pendiente vivo', () => {
  const cash = buildCashView({ group, config, members, loans: [], now,
    charges: [{ ...charge('p', 'a', 'fee', '10', 20, 8), fine_amount: 3 }] });
  expect(cash.months[9]).toMatchObject({ applied: 8, pending: cash.totals.overdueTotal, partial: 1 });
  const entry = cash.members.find(m => m.id === 'a')?.periods['2026-10'];
  expect(entry?.finePaid).toBe(3);
  expect(entry?.finePending).toBeCloseTo(cash.months[9].pending - 15);
  expect(cash.months[9].pending).toBeGreaterThan(15);
});

it('conserva el abono anterior al ciclo, la última fecha local y el saldo sin mora', () => {
  const abono = { ...charge('a', 'a', 'fee', '01', 20, 10), last_partial_at: '2025-12-29T02:00:00Z' };
  const input = { group, members, config, loans: [], charges: [abono, charge('g', 'a', 'adminFee', '01', 0.5)] };
  const view = buildCashView({ ...input, now: new Date('2025-12-29T02:01:00Z') });
  expect(view.months[0]).toMatchObject({ partial: 1, applied: 10, pending: 10.5, complete: 0 });
  expect(view.members.find(m => m.id === 'a')?.periods['2026-01']).toMatchObject({
    applied: 10, pending: 10.5, total: 20.5, lastDay: '2025-12-28', overdue: 0, dueAmount: 10.5,
  });
  const late = buildCashView({ ...input, now: new Date('2026-01-18T12:00:00Z') });
  expect(late.months[0].partial).toBe(1);
  expect(late.totals.overdueTotal).toBeGreaterThan(10.5);
  const closed = buildCashView({ ...input, now, charges: [charge('a', 'a', 'fee', '01', 20, 20)] });
  expect(closed.months[0]).toMatchObject({ complete: 1, partial: 0, pending: 0 });
});

it('separa el próximo vencimiento del saldo total de un mes con varios plazos', () => {
  const view = buildCashView({ group, config, members, loans: [], now: new Date('2026-01-01T12:00:00Z'),
    charges: [{ ...charge('b', 'a', 'fee', '01', 10), due_date: due('02') }, charge('a', 'a', 'fee', '01', 20, 5)] });
  expect(view.members.find(m => m.id === 'a')?.periods['2026-01']).toMatchObject({
    total: 30, applied: 5, pending: 25, dueAmount: 15, dueDay: '2026-01-15',
  });
});
