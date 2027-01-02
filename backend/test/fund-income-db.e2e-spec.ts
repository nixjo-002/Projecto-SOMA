import { randomUUID } from 'crypto';
import { DatabaseService } from '../src/database.service';
import { ChargesService } from '../src/charges/charges.service';
import { ChargesReportsService } from '../src/charges/charges-reports.service';
import { CashStatementService } from '../src/charges/cash-statement.service';
import type { NotificationQueueService } from '../src/notifications/notification-queue.service';
import type { HumanizationService } from '../src/humanization/humanization.service';
import { PersonalManagementService } from '../src/personal-management/personal-management.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Ingreso desde Fondos de SOMA', () => {
  const db = new DatabaseService();
  const previous = process.env.SOMA_FUND_OWNER_USER_ID;
  const owner = randomUUID();
  const groupId = randomUUID();
  const service = new PersonalManagementService(db, new ChargesReportsService(db),
    undefined, undefined, undefined, new CashStatementService(db));
  const move = (amount: number, requestId = randomUUID()) =>
    service.fundIncome(owner, { groupId, amount, requestId }, owner);

  beforeAll(async () => {
    await db.onModuleInit();
    process.env.SOMA_FUND_OWNER_USER_ID = owner;
    await db.query(`INSERT INTO users (id, first_name, second_name, cedula, email, password, is_active)
      VALUES ($1, 'Ana', 'Prueba', $2, $3, 'x', true)`, [owner, String(Math.floor(1e9 + Math.random() * 9e9)), owner + '@test.local']);
    await db.query('INSERT INTO personal_profiles (user_id, opening_balance) VALUES ($1, 10)', [owner]);
    await seedFund(groupId);
  });

  async function seedFund(groupId: string) {
    await db.query(`INSERT INTO savings_groups (id, name, slug, cycle_year, modules_config)
      VALUES ($1, 'Prueba', $2, 2026, '{"finesToSomaFund":{"enabled":true}}')`, [groupId, 'income-' + groupId]);
    await db.query('INSERT INTO group_members (group_id, user_id, is_group_admin) VALUES ($1, $2, true)', [groupId, owner]);
    await db.query('INSERT INTO personal_group_links (group_id, user_id) VALUES ($1, $2)', [groupId, owner]);
    const charge = randomUUID();
    await db.query(`INSERT INTO charges (id,group_id,user_id,type,amount,due_date,period,status)
      VALUES ($1,$2,$3,'fine',4.25,'2026-02-06','2026-02','pending')`, [charge, groupId, owner]);
    const queue = { enqueue: jest.fn().mockResolvedValue(true) } as unknown as NotificationQueueService;
    const charges = new ChargesService(db, queue, {} as HumanizationService);
    await charges.processBatchPayment({ charges: [{ id: charge, amount: 4.25 }], notes: '', paidAt: '2026-02-10T15:00:00Z', groupId });
  }
  afterAll(async () => {
    if (previous === undefined) delete process.env.SOMA_FUND_OWNER_USER_ID;
    else process.env.SOMA_FUND_OWNER_USER_ID = previous;
    await db.getPool().end();
  });

  it('impide gastar fondos ajenos, usar otro grupo o exceder el saldo', async () => {
    const dto = { groupId, amount: 1, requestId: randomUUID() };
    await expect(service.fundIncome(owner, dto, randomUUID())).rejects.toThrow('titular');
    await expect(service.fundIncome(owner, { ...dto, groupId: randomUUID() }, owner)).rejects.toThrow('Saldo');
    await expect(move(4.26)).rejects.toThrow('Saldo');
  });

  it('un reintento abona una sola vez, mantiene el total y la anulación devuelve el saldo', async () => {
    const before = await service.getDashboard(owner);
    const request = randomUUID();
    const [a, b] = await Promise.all([move(1.23, request), move(1.23, request)]);
    expect(a.id).toBe(b.id);
    await expect(move(1.24, request)).rejects.toThrow('ya se usó');
    const after = await service.getDashboard(owner);
    expect(after.summary).toMatchObject({ bank_balance: 11.23, cash_balance: 0, soma_fund: 3.02, balance: before.summary.balance });
    expect(Number(after.summary.income)).toBe(1.23);
    expect(after.account_statement?.month_end).toBe(before.account_statement?.month_end);
    expect(after.soma_fund_movements?.at(-1)).toMatchObject({ via: 'bank', amount: -1.23, balanceAfter: 3.02 });
    await expect(service.voidTransaction(owner, a.id, randomUUID())).rejects.toThrow();
    await service.voidTransaction(owner, a.id, owner);
    expect((await service.getDashboard(owner)).summary).toMatchObject({ bank_balance: 10, soma_fund: 4.25 });
    await expect(move(1.23, request)).rejects.toThrow('ya se usó');
  });

  it('conserva el fondo desvinculado y evita un doble gasto simultáneo', async () => {
    await service.unlinkGroup(owner, groupId);
    const results = await Promise.allSettled([move(4.25), move(4.25)]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const dashboard = await service.getDashboard(owner);
    expect(dashboard.summary).toMatchObject({ bank_balance: 14.25, soma_fund: 0 });
    expect(dashboard.account_statement?.month_end).toBe(14.25);
  });

  it('retira de dos grupos en un solo ingreso y devuelve cada parte al anular', async () => {
    const a = randomUUID(), b = randomUUID();
    await seedFund(a);
    await seedFund(b);
    await service.unlinkGroup(owner, a);
    const before = await service.getDashboard(owner);
    const parts = [{ groupId: a, amount: 4.25 }, { groupId: b, amount: 0.15 }];
    const dto = { requestId: randomUUID(), amount: 4.40, parts };
    const run = (body = dto) => service.fundIncome(owner, body, owner);
    await expect(run({ ...dto, amount: 4.39 })).rejects.toThrow('total');
    await expect(run({ ...dto, parts: [parts[0], { groupId: a, amount: 0.15 }] })).rejects.toThrow('grupos');
    await expect(run({ ...dto, parts: [{groupId: a, amount: 0.14}, {groupId: b, amount: 4.26}] })).rejects.toThrow('Saldo');
    const { id } = await run();
    expect((await run({ ...dto, parts: [...parts].reverse() })).id).toBe(id);
    await expect(run({ ...dto, parts: [{groupId: a, amount: 0.15}, {groupId: b, amount: 4.25}] })).rejects.toThrow('ya se usó');
    const after = await service.getDashboard(owner);
    expect(after.summary.bank_balance).toBeCloseTo(before.summary.bank_balance + 4.40);
    expect(after.summary.soma_fund).toBe(4.10);
    expect(after.account_statement?.month_end).toBe(before.account_statement?.month_end);
    expect(after.transactions.filter(t => t.id === id)).toMatchObject([{ is_fund_income: true, amount: '4.40' }]);
    await expect(service.voidTransaction(owner, id, randomUUID())).rejects.toThrow();
    await service.voidTransaction(owner, id, owner);
    const restored = await service.getDashboard(owner);
    expect(restored.summary.soma_fund).toBe(before.summary.soma_fund);
    expect(restored.soma_fund_movements).toEqual(before.soma_fund_movements);
    const full = await run({ requestId: randomUUID(), amount: 8.5, parts: [a, b].map(groupId => ({ groupId, amount: 4.25 })) });
    expect((await service.getDashboard(owner)).summary.soma_fund).toBe(0);
    await service.voidTransaction(owner, full.id, owner);
  });
});
