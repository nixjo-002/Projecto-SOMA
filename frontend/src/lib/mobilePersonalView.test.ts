import { describe, expect, it } from 'vitest';
import { buildMobileAccountStatement, buildMobileCash, buildMobileFlows, buildMobilePersonalOverview, buildMobilePersonalStatement, buildMobileSomaFund } from './mobilePersonalView';
import type { Transaction } from '@/components/admin/personal/types';

const tx = (id: string, day: string, kind: 'income' | 'expense', amount: string, balance: string, extra: Partial<Transaction> = {}): Transaction =>
  ({ id, kind, amount, occurred_on: `${day}T00:00:00.000Z`, description: id, balance_after: balance, ...extra });

describe('estado de cuenta de Mis finanzas en la app', () => {
  it('conserva los abonos de interés en su fecha y el saldo de cierre', () => {
    const view = buildMobilePersonalStatement([
      tx('int-2', '2026-12-16', 'income', '0.15', '1000.30', { interest_accrual_id: 'a2' }),
      tx('super', '2026-12-15', 'expense', '50.00', '1000.15', { category_name: 'Comida' }),
      tx('int-1', '2026-12-15', 'income', '0.15', '1050.15', { interest_accrual_id: 'a1' }),
      tx('sueldo', '2026-12-01', 'income', '1050.00', '1050.00'),
    ]);
    expect(view.interest).toBeNull();
    expect(view.days.map(d => [d.day, d.closing, d.rows.map(r => [r.id, r.amount])])).toEqual([
      ['2026-12-16', 1000.3, [['int-2', 0.15]]],
      ['2026-12-15', 1000.15, [['super', 50], ['int-1', 0.15]]],
      ['2026-12-01', 1050, [['sueldo', 1050]]],
    ]);
  });
  it('sin interés no inventa la línea', () => {
    expect(buildMobilePersonalStatement([tx('a', '2026-12-01', 'income', '10', '10')]).interest).toBeNull();
    expect(buildMobilePersonalStatement([]).days).toEqual([]);
  });
});

describe('gastos e ingresos del mes (filtros de Movimientos en la app)', () => {
  it('incluye cada interés en ingresos una vez y separa los préstamos', () => {
    const transactions = [
      tx('super', '2026-12-15', 'expense', '50.10', '900', { category_id: 'c1', category_name: 'Comida', category_color: '#f00' }),
      tx('pan', '2026-12-14', 'expense', '0.20', '950.10', { category_id: 'c1', category_name: 'Comida', category_color: '#f00' }),
      tx('luz', '2026-12-10', 'expense', '20', '950.30', { category_id: 'c2', category_name: 'Servicios', category_color: '#00f' }),
      tx('prestamo', '2026-12-05', 'expense', '100', '970.30', { loan_id: 'l1' }),
      tx('int', '2026-12-02', 'income', '0.30', '1070.30', { interest_accrual_id: 'a1' }),
      tx('sueldo', '2026-12-01', 'income', '1070', '1070'),
    ];
    const flows = buildMobileFlows(transactions);
    expect(flows.expense).toMatchObject({ total: 70.3, count: 3, others: 100 });
    expect(flows.expense.categories.map((c) => [c.key, c.name, c.amount, c.count])).toEqual([['c1', 'Comida', 50.3, 2], ['c2', 'Servicios', 20, 1]]);
    expect(flows.income).toMatchObject({ total: 1070.3, count: 2, others: 0 });
    expect(flows.income.categories.find(c => c.key === 'bank-interest')).toMatchObject({ amount: 0.3, count: 1 });
    expect(flows.days?.flatMap(day => day.rows).filter(r => r.id === 'int')).toHaveLength(1);
    // Cada fila dice qué filtro pasa y su categoría: la app filtra sin sumar.
    const rows = buildMobilePersonalStatement(transactions).days.flatMap((d) => d.rows);
    expect(rows.map((r) => [r.id, r.flow, r.categoryKey])).toEqual([
      ['super', 'expense', 'c1'], ['pan', 'expense', 'c1'], ['luz', 'expense', 'c2'], ['prestamo', null, 'none'], ['int', 'income', 'bank-interest'], ['sueldo', 'income', 'none'],
    ]);
  });
});

describe('Resumen y Fondos de SOMA de Mis finanzas en la app', () => {
  const dashboard = {
    month: '2026-12',
    profile: { can_view_soma_fund: true, first_name: 'Ana', last_name: 'Vera', opening_balance: '0', opening_balance_date: '2026-01-01' },
    interest: null,
    balance_history: [{ date: '2026-11-01', balance: '900.00' }, { date: '2026-12-15', balance: '1000.15' }],
    transactions: [
      tx('super', '2026-12-15', 'expense', '50.00', '1000.15', { category_id: 'c1', category_name: 'Comida' }),
      tx('bus', '2026-12-10', 'expense', '10.00', '1050.15', { category_id: 'c2', category_name: 'Transporte' }),
      tx('sueldo', '2026-12-01', 'income', '1060.15', '1060.15'),
    ],
    categories: [],
    linked_groups: [{ id: 'g1', name: 'Grupo 2026', capital_available: 500, soma_fund: 12.5 }],
    soma_fund_movements: [
      { id: 'f1', day: '2026-11-20', at: 'x', amount: 2.5, memberName: 'Vera - Ana', chargeType: 'fee', via: 'payment', groupId: 'g1', groupName: 'Grupo 2026', balanceAfter: 2.5 },
      { id: 'f2', day: '2026-12-03', at: 'x', amount: 10, memberName: null, chargeType: 'loan_interest', via: 'savings', groupId: 'g1', groupName: 'Grupo 2026', balanceAfter: 12.5 },
    ],
    obligations: [{ id: 'o1', kind: 'expense', frequency: 'monthly', amount: '30.00', description: 'Luz', due_on: '2026-12-10', active: true, reminder_due: true }],
    loans: [{ id: 'l1', borrower_name: 'Luis', original_amount: '100', outstanding_amount: '40.00', lent_on: '2026-10-01', reminder_due: true, payments: [] }],
    descriptions: [],
    plans: [{ id: 'p1', kind: 'expense', amount: '20.00', planned_on: '2026-12-20', description: 'Regalo', status: 'planned' }],
    summary: { income: '1060.15', expense: '60.00', loaned: '0', loan_recovered: '0', pending_expenses: '0', balance: 1512.65, personal_balance: 1000.15, linked_capital: 500, soma_fund: 12.5 },
  } as unknown as import('@/components/admin/personal/types').Dashboard;

  it('administrar una caja no da acceso al fondo', () => {
    const view = buildMobilePersonalOverview({ ...dashboard,
      profile: { ...dashboard.profile, can_manage_groups: true, can_view_soma_fund: false },
    }, '2026-12-16');
    expect(view.hero.parts.map(p => p.key)).toEqual(['own', 'groups']);
    expect(view.groups[0]).toMatchObject({ capital: 500, somaFund: 0 });
  });

  it('arma el total bajo gestión en tres partes, el mes y lo que pide atención', () => {
    const view = buildMobilePersonalOverview(dashboard, '2026-12-16');
    expect(view.hero.total).toBe(1512.65);
    expect(view.hero.withGroups).toBe(true);
    expect(view.hero.parts.map((p) => [p.key, p.value])).toEqual([['own', 1000.15], ['groups', 500], ['soma', 12.5]]);
    expect(view.hero.change).toBe(100.15);
    expect(view.groups).toEqual([{ id: 'g1', name: 'Grupo 2026', capital: 500, somaFund: 12.5 }]);
    expect(view.month).toMatchObject({ income: 1060.15, expense: 60, net: 1000.15 });
    expect(view.month.categories.map((c) => [c.name, c.amount, c.width])).toEqual([['Comida', 50, 1], ['Transporte', 10, 0.2]]);
    expect(view.payables).toEqual({ total: 50, count: 2 });
    expect(view.receivables).toEqual({ total: 40, count: 1 });
    expect(view.attention.map((a) => [a.kind, a.title])).toEqual([['payment', 'Luz'], ['loan', 'Luis']]);
    expect(view.interest).toBeNull();
    expect(view.hero.historyLabel).toBe('Tu dinero personal');
    expect(view.recent.wholeAccount).toBe(false);
  });

  it('muestra los seis últimos abonos por separado aunque solo haya intereses', () => {
    const transactions = Array.from({ length: 7 }, (_, i) =>
      tx('int-' + i, '2026-12-' + (16 - i), 'income', '0.15', String(100 - i * 0.15), { interest_accrual_id: 'a' + i }),
    );
    const { recent } = buildMobilePersonalOverview({ ...dashboard, transactions }, '2026-12-16');
    expect(recent.items.map((item) => item.id)).toEqual(['int-0', 'int-1', 'int-2', 'int-3', 'int-4', 'int-5']);
    expect(recent.items[0]).toMatchObject({ categoryKey: 'bank-interest', amount: 0.15, balanceAfter: 100 });
    expect(recent.interest).toBeNull();
  });

  it('sin grupos vinculados no hay estado de cuenta de toda la cuenta', () => {
    expect(buildMobileAccountStatement(dashboard)).toBeNull();
  });

  it('resta las salidas del disponible sin contarlas como multas y conserva el historial', () => {
    const movements = dashboard.soma_fund_movements!;
    const income = { ...movements[0], id: 'bank:1', chargeType: 'fund_income', via: 'bank' as const,
      day: '2027-01-01', amount: -12.5, memberName: null, balanceAfter: 0 };
    const fund = buildMobileSomaFund({ ...dashboard, soma_fund_movements: [...movements, income] });
    expect(fund).toMatchObject({ total: 0, count: 2, sources: [] });
    expect(fund.byConcept).toHaveLength(2);
    expect(fund.months[0].rows[0]).toMatchObject({ amount: -12.5, concept: 'Ingreso a mi cuenta bancaria' });
    const partial = buildMobileSomaFund({ ...dashboard, soma_fund_movements: [...movements, { ...income, amount: -1.23, balanceAfter: 11.27 }] });
    expect(partial.sources).toEqual([{ id: 'g1', name: 'Grupo 2026', available: 11.27 }]);
  });

  it('los Fondos de SOMA llevan total, concepto y meses del más reciente al más antiguo', () => {
    const fund = buildMobileSomaFund(dashboard);
    expect(fund).toMatchObject({ total: 12.5, count: 2, withSavings: 10 });
    expect(fund.byConcept.map((c) => [c.label, c.amount])).toEqual([['Multa de préstamo', 10], ['Multa de cuota', 2.5]]);
    expect(fund.months.map((m) => [m.month, m.total])).toEqual([['2026-12', 10], ['2026-11', 2.5]]);
    expect(fund.months[0].rows[0]).toMatchObject({ concept: 'Multa de préstamo', viaSavings: true, balanceAfter: 12.5 });
  });
});

describe('estado de cuenta de toda la cuenta (con grupos vinculados)', () => {
  const tx = (id: string, kind: 'income' | 'expense', amount: string, day: string, extra: Partial<Transaction> = {}) =>
    ({ id, kind, amount, description: id, occurred_on: day, category_name: null, balance_after: '1', ...extra }) as Transaction;
  const group = (id: string, day: string, amount: number, balanceAfter: number, extra: Record<string, unknown> = {}) =>
    ({ id, source: 'group', groupId: 'g', groupName: 'Grupo 2026', kind: 'payment', day, title: id, detail: null, amount, balanceAfter, transfer: false, parentId: null, ...extra });
  const dashboard = {
    month: '2026-12',
    transactions: [tx('mercado', 'expense', '40.00', '2026-12-05'), tx('int', 'income', '0.62', '2026-12-06', { interest_accrual_id: 'a1' })],
    linked_groups: [{ id: 'g', name: 'Grupo 2026', capital_available: 800 }],
    obligations: [],
    loans: [],
    plans: [],
    summary: { income: '0.62', expense: '40', loan_recovered: '0', balance: 1085.62, personal_balance: 285.62, linked_capital: 800, soma_fund: 5 },
    account_statement: {
      month_start: 1200,
      month_end: 1085.62,
      rows: [
        { id: 'p:int', source: 'personal', transactionId: 'int', day: '2026-12-06', amount: 0.62, balanceAfter: 1085.62 },
        { id: 'p:mercado', source: 'personal', transactionId: 'mercado', day: '2026-12-05', amount: -40, balanceAfter: 1085 },
        group('g:v:2', '2026-12-04', 25, 1125, { title: 'Pago de Pérez - Ana', detail: 'Cuota y administración' }),
        group('g:sf:v:2', '2026-12-04', -3, 1125, { kind: 'soma_fines', transfer: true, parentId: 'g:v:2', detail: 'Multa de Pérez - Ana' }),
        group('g:l:1', '2026-12-02', -100, 1100, { kind: 'loan' }),
      ],
      history: [{ date: '2026-11-30', balance: 1000 }, { date: '2026-12-06', balance: 1085.62 }],
    },
  } as unknown as import('@/components/admin/personal/types').Dashboard;

  it('conserva el total del pago y el saldo sin detallar conceptos', () => {
    const view = buildMobileAccountStatement(dashboard)!;
    expect(view).toMatchObject({ monthStart: 1200, monthEnd: 1085.62, income: 25.62, expense: 140, groupsIncome: 25, groupsExpense: 100, somaFines: 3 });
    expect(view.interest).toBeNull();
    expect(view.days.map((d) => [d.day, d.closing, d.items.map((i) => i.id)])).toEqual([
      ['2026-12-06', 1085.62, ['int']],
      ['2026-12-05', 1085, ['mercado']],
      ['2026-12-04', 1125, ['g:v:2']],
      ['2026-12-02', 1100, ['g:l:1']],
    ]);
    expect(view.days[0].items[0]).toMatchObject({ type: 'personal', amount: 0.62, balanceAfter: 1085.62, flow: 'income' });
    expect(view.days[2].items[0]).toMatchObject({ type: 'group', detail: null, group: 'Grupo 2026', amount: 25, fines: [{ id: 'g:sf:v:2', amount: 3, detail: 'Multa de Pérez - Ana', balanceAfter: 1125 }] });
  });

  it('el Resumen dibuja el saldo de toda la cuenta y sus últimos movimientos', () => {
    const view = buildMobilePersonalOverview(dashboard, '2026-12-16');
    expect(view.hero.historyLabel).toBe('Saldo de la cuenta');
    expect(view.hero.change).toBe(85.62);
    expect(view.recent.wholeAccount).toBe(true);
    expect(view.recent.items.map((i) => i.id)).toEqual(['int', 'mercado', 'g:v:2', 'g:l:1']);
    expect(view.recent.items[0]).toMatchObject({ categoryKey: 'bank-interest', amount: 0.62, balanceAfter: 1085.62 });
    expect(view.recent.interest).toBeNull();
  });
});

describe('efectivo en la app (docs/efectivo.md)', () => {
  const transactions = [
    tx('pan', '2026-12-16', 'expense', '3.50', '96.50', { account: 'cash', category_id: 'c1', category_name: 'Comida' }),
    tx('retiro-b', '2026-12-15', 'expense', '60', '940', { transfer_id: 't1' }),
    tx('retiro-c', '2026-12-15', 'income', '60', '100', { account: 'cash', transfer_id: 't1' }),
    tx('luz', '2026-12-10', 'expense', '20', '1000', { category_id: 'c2', category_name: 'Servicios' }),
  ];
  const dashboard = {
    month: '2026-12',
    summary: { income: '0', expense: '23.5', loan_recovered: '0', loaned: '0', pending_expenses: '0', balance: 1036.5, personal_balance: 1036.5, bank_balance: 940, cash_balance: 96.5, cash_enabled: true, linked_capital: 0 },
    statement: { month_start: '1020', month_end: '940' },
    cash_statement: { month_start: '40', month_end: '96.5' },
    profile: { cash_opening_balance: '40' },
    balance_history: [{ date: '2026-12-01', balance: '1020' }, { date: '2026-12-15', balance: '940' }],
    transactions, categories: [], linked_groups: [], obligations: [], loans: [], plans: [],
  } as unknown as Parameters<typeof buildMobileCash>[0];

  it('cada cuenta con su estado de cuenta y su saldo', () => {
    expect(buildMobilePersonalStatement(transactions).days.flatMap((d) => d.rows.map((r) => r.id))).toEqual(['retiro-b', 'luz']);
    const cash = buildMobileCash(dashboard)!;
    expect(cash).toMatchObject({ bank: 940, cash: 96.5, opening: 40, monthStart: 40, monthEnd: 96.5, income: 60, expense: 3.5 });
    expect(cash.statement.days.map((d) => [d.day, d.closing])).toEqual([['2026-12-16', 96.5], ['2026-12-15', 100]]);
    expect(cash.statement.days[1].rows[0]).toMatchObject({ account: 'cash', transfer: true, flow: null });
  });

  it('Gastos junta las dos cuentas y deja fuera el retiro; el saldo muestra banco y efectivo', () => {
    const flows = buildMobileFlows(transactions);
    expect(flows.expense).toMatchObject({ total: 23.5, count: 2, others: 0 });
    expect(flows.days.flatMap((d) => d.rows.map((r) => [r.id, r.account]))).toEqual([['pan', 'cash'], ['luz', 'bank']]);
    const hero = buildMobilePersonalOverview(dashboard, '2026-12-16').hero;
    expect(hero).toMatchObject({ total: 1036.5, split: { bank: 940, cash: 96.5 }, historyLabel: 'Tu cuenta del banco', change: -80 });
  });

  it('sin efectivo no hay vista de efectivo ni desglose', () => {
    const plain = { ...dashboard, summary: { ...dashboard.summary, cash_enabled: false } };
    expect(buildMobileCash(plain)).toBeNull();
    expect(buildMobilePersonalOverview(plain, '2026-12-16').hero.split).toBeNull();
  });
});
