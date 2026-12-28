import { randomUUID } from 'crypto';
import {
  SubscriptionsService,
  subscriptionPayouts,
} from '../src/subscriptions/subscriptions.service';
import { DatabaseService } from '../src/database.service';
import { ChargesService } from '../src/charges/charges.service';
import { ChargesReportsService } from '../src/charges/charges-reports.service';
import { CashStatementService } from '../src/charges/cash-statement.service';
import { AdminFeePayoutService } from '../src/charges/admin-fee-payout.service';
import { CapitalBooksService } from '../src/capital/capital-books.service';
import { loadGroupCash, rowsOf } from '../src/capital/group-cash';
import { LEDGER_INTEGRITY_SQL } from '../src/charges/ledger-integrity.service';
import type { NotificationQueueService } from '../src/notifications/notification-queue.service';
import type { HumanizationService } from '../src/humanization/humanization.service';

// Pago de la gestión a la administración (docs/pago-de-gestion.md) contra el esquema real: el
// corte entrega lo pagado y cubre lo que falta con el ahorro (o el grupo); la caja, las bolsas,
// el Resumen, el estado de cuenta y la cuenta personal cuadran; el pago tardío devuelve el
// ahorro; la reversión deshace todo; y el libro queda sin excepciones en cada paso.
const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

const JAN_DUE = '2027-01-13T04:59:59.999Z'; // 12/01 23:59:59 de Ecuador
const CUT = new Date('2027-01-13T14:00:00Z'); // 13/01, 9:00 de Ecuador

describeDb('Pago de la gestión a la administración (Postgres real)', () => {
  const db = new DatabaseService();
  const queue = {
    enqueue: jest.fn().mockResolvedValue(true),
    enqueueMedia: jest.fn().mockResolvedValue(true),
  } as unknown as NotificationQueueService;
  const capital = new CapitalBooksService(db);
  const charges = new ChargesService(
    db,
    queue,
    {} as unknown as HumanizationService,
    capital,
  );
  const reports = new ChargesReportsService(db);
  const statement = new CashStatementService(db);
  const payouts = new AdminFeePayoutService(db, capital, queue);
  const previousAdminPhone = process.env.ADMIN_WHATSAPP_PHONE;
  let groupId: string;
  let admin: string;
  const ids = { Ana: '', Beto: '', Caro: '' };
  const adminFee: Record<string, string> = {};

  const user = async (name: string, phone: string | null) =>
    rowsOf<{ id: string }>(
      await db.query(
        `INSERT INTO users (first_name, second_name, cedula, email, password, is_active, telefono)
         VALUES ($1, 'Prueba', $2, $3, 'x', true, $4) RETURNING id`,
        [
          name,
          String(Math.floor(1e9 + Math.random() * 9e9)),
          `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@test.local`,
          phone,
        ],
      ),
    )[0].id;
  const charge = async (userId: string, type: string, amount: number) =>
    rowsOf<{ id: string }>(
      await db.query(
        `INSERT INTO charges (group_id, user_id, type, amount, due_date, period, status) VALUES ($1, $2, $3, $4, $5, '2027-01', 'pending') RETURNING id`,
        [groupId, userId, type, amount, new Date(JAN_DUE)],
      ),
    )[0].id;
  const pay = (id: string, amount: number, paidAt: string) =>
    charges.processBatchPayment({
      charges: [{ id, amount }],
      notes: '',
      paidAt,
      groupId,
    });
  const integrity = async () => rowsOf(await db.query(LEDGER_INTEGRITY_SQL));
  const income = async () =>
    (await new SubscriptionsService(db).list()).payouts.filter(
      (p) => p.groupId === groupId,
    );
  const cash = async () => (await loadGroupCash(db, groupId)).cash;
  const card = async () =>
    (await reports.getMonthlyMetrics(groupId, '2027-02')).global.physicalCash;

  beforeAll(async () => {
    process.env.ADMIN_WHATSAPP_PHONE = '0990000000';
    await db.onModuleInit();
    admin = await user('Nixon', '0990000009');
    await db.query('INSERT INTO personal_profiles (user_id) VALUES ($1)', [
      admin,
    ]);
    groupId = rowsOf<{ id: string }>(
      await db.query(
        `INSERT INTO savings_groups (name, slug, cycle_year, modules_config) VALUES ($1, $1, 2027, $2) RETURNING id`,
        [
          `gestion-${randomUUID().slice(0, 8)}`,
          JSON.stringify({
            fees: {
              enabled: true,
              amount: 20,
              paymentDayOfMonth: 12,
              fineType: 'none',
            },
            adminFee: {
              enabled: true,
              amount: 0.5,
              paymentDayOfMonth: 12,
              frequency: 'monthly',
            },
            adminFeePayout: {
              enabled: true,
              recipientUserId: admin,
              since: '2027-01',
            },
          }),
        ],
      ),
    )[0].id;
    ids.Ana = await user('Ana', '0991111111');
    ids.Beto = await user('Beto', '0992222222');
    ids.Caro = await user('Caro', '0993333333');
    for (const userId of Object.values(ids)) {
      await db.query(
        'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)',
        [groupId, userId],
      );
      adminFee[userId] = await charge(userId, 'adminFee', 0.5);
    }
    // Ana paga cuota y gestión; Beto solo la cuota; Caro nada.
    await pay(await charge(ids.Ana, 'fee', 20), 20, '2027-01-05T15:00:00Z');
    await pay(adminFee[ids.Ana], 0.5, '2027-01-05T15:00:00Z');
    await pay(await charge(ids.Beto, 'fee', 20), 20, '2027-01-06T15:00:00Z');
    await charge(ids.Caro, 'fee', 20);
  });
  afterAll(async () => {
    process.env.ADMIN_WHATSAPP_PHONE = previousAdminPhone;
    await db.getPool().end();
  });

  it('antes del vencimiento no entrega nada', async () => {
    expect(
      await payouts.runGroup(groupId, new Date('2027-01-12T20:00:00Z')),
    ).toEqual([]);
    expect(await cash()).toBe(40);
  });

  it('el corte entrega lo pagado y cubre lo que falta con el ahorro o con el grupo', async () => {
    const done = await payouts.runGroup(groupId, CUT);
    expect(done).toEqual([
      expect.objectContaining({ period: '2027-01', total: 1.5 }),
    ]);
    const [payout] = rowsOf<{
      id: string;
      total: string;
      paid_total: string;
      covered_savings: string;
      covered_fund: string;
      personal_transaction_id: string;
    }>(
      await db.query('SELECT * FROM admin_fee_payouts WHERE group_id = $1', [
        groupId,
      ]),
    );
    expect(
      [
        payout.total,
        payout.paid_total,
        payout.covered_savings,
        payout.covered_fund,
      ].map(Number),
    ).toEqual([1.5, 0.5, 0.5, 0.5]);

    // Ingreso en la cuenta personal, el mismo monto y el día del corte en Ecuador.
    const [personalIncome] = rowsOf<{
      kind: string;
      amount: string;
      occurred_on: string;
      voided_at: Date | null;
    }>(
      await db.query(
        `SELECT kind, amount, occurred_on::text, voided_at FROM personal_transactions WHERE id = $1`,
        [payout.personal_transaction_id],
      ),
    );
    expect(personalIncome).toEqual({
      kind: 'income',
      amount: '1.50',
      occurred_on: '2027-01-13',
      voided_at: null,
    });

    expect(await income()).toMatchObject([
      {
        id: payout.id,
        reconciliation: 'matched',
        paid: 50,
        coveredSavings: 50,
        coveredFund: 50,
      },
    ]);
    // La gestión sigue pendiente para Beto y Caro.
    const statuses = rowsOf<{ user_id: string; status: string }>(
      await db.query(
        `SELECT user_id, status FROM charges WHERE id = ANY($1::uuid[])`,
        [Object.values(adminFee)],
      ),
    );
    expect(statuses.find((s) => s.user_id === ids.Beto)?.status).toBe(
      'pending',
    );
    expect(statuses.find((s) => s.user_id === ids.Caro)?.status).toBe(
      'pending',
    );

    // Caja (para prestar) y Resumen dicen lo mismo: 40,50 cobrados − 1,50 entregados.
    expect(await cash()).toBe(39);
    expect(await card()).toBe(39);
    const books = await capital.loadBooks(db, groupId);
    expect(books.members[ids.Beto].fee.free).toBe(1950);
    expect(books.members[ids.Ana].fee.free).toBe(2000);
    expect(await capital.listNegativeBuckets()).toEqual([]);
    expect(await integrity()).toEqual([]);
  });

  it('avisa a quien se le cubrió y a la administración, una sola vez', async () => {
    const keys = rowsOf<{ receipt_key: string }>(
      await db.query(
        `SELECT receipt_key FROM notification_logs WHERE group_id = $1 AND receipt_key LIKE 'admin-fee-%' ORDER BY 1`,
        [groupId],
      ),
    );
    expect(
      keys.filter((k) => k.receipt_key.startsWith('admin-fee-cover:')),
    ).toHaveLength(2);
    expect(
      keys.filter((k) => k.receipt_key.startsWith('admin-fee-payout:')),
    ).toHaveLength(1);
    expect(
      await payouts.runGroup(groupId, new Date('2027-01-13T20:00:00Z')),
    ).toEqual([]);
    const again = rowsOf(
      await db.query(
        `SELECT 1 FROM notification_logs WHERE group_id = $1 AND receipt_key LIKE 'admin-fee-%'`,
        [groupId],
      ),
    );
    expect(again).toHaveLength(3);
  });

  it('el estado de cuenta muestra la salida y cierra igual que el Resumen', async () => {
    const result = await statement.getYear(groupId, 2027);
    const out = result.entries.find((e) => e.kind === 'admin_fee_payout');
    expect(out).toMatchObject({ amount: -1.5 });
    let carry = 0;
    for (const month of result.months.slice(0, 2)) {
      const m = await reports.getMonthlyMetrics(groupId, month.month);
      carry +=
        m.cashReconciliation.voucherTotal -
        m.global.monthlyDisbursed +
        m.global.monthlyLiquidityNet -
        (m.global.closeoutPayoutsMonthly ?? 0) -
        (m.global.adminFeePayoutsMonthly ?? 0);
      expect(month.closing).toBeCloseTo(carry, 2);
    }
  });

  it('detecta diferencias en la cuenta personal sin registrar otro cobro', async () => {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');
      const check = async (status: string) => {
        const rows = (await subscriptionPayouts(client)).rows.filter(
          (p) => p.groupId === groupId,
        );
        expect(rows).toMatchObject([{ cents: 150, reconciliation: status }]);
      };
      await client.query(
        `UPDATE personal_transactions SET amount=1.49 WHERE id IN
                (SELECT personal_transaction_id FROM admin_fee_payouts WHERE group_id=$1)`,
        [groupId],
      );
      await check('amount');
      await client.query(
        `UPDATE personal_transactions SET amount=1.50, occurred_on=occurred_on+1 WHERE id IN
                (SELECT personal_transaction_id FROM admin_fee_payouts WHERE group_id=$1)`,
        [groupId],
      );
      await check('date');
      await client.query(
        'UPDATE admin_fee_payouts SET personal_transaction_id=NULL WHERE group_id=$1',
        [groupId],
      );
      await check('missing');
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('un cargo de gestión ya entregado no se puede borrar', async () => {
    await expect(charges.deleteCharge(adminFee[ids.Caro])).rejects.toThrow(
      /gestión/,
    );
  });

  it('cuando Beto paga la gestión, su ahorro vuelve y la caja también', async () => {
    await pay(adminFee[ids.Beto], 0.5, '2027-02-02T15:00:00Z');
    expect(await income()).toMatchObject([
      {
        day: '2027-01-13',
        cents: 150,
        savings: 0,
        fund: 50,
        coveredSavings: 50,
        reconciliation: 'matched',
      },
    ]);
    expect(await cash()).toBe(39.5);
    expect(await card()).toBe(39.5);
    expect(
      (await capital.loadBooks(db, groupId)).members[ids.Beto].fee.free,
    ).toBe(2000);
    const mine = (await reports.getChargesByUserInGroup(
      ids.Beto,
      groupId,
    )) as Array<{
      type: string;
      admin_fee_settled?: boolean;
      admin_fee_cover_fee?: number;
    }>;
    expect(mine.find((c) => c.type === 'adminFee')).toMatchObject({
      admin_fee_settled: true,
      admin_fee_cover_fee: 0,
    });
    expect(await integrity()).toEqual([]);
  });

  it('revertir anula el ingreso, devuelve el dinero a la caja y el corte vuelve a liquidar', async () => {
    const [payout] = rowsOf<{ id: string; personal_transaction_id: string }>(
      await db.query(
        'SELECT id, personal_transaction_id FROM admin_fee_payouts WHERE group_id = $1 AND reversed_at IS NULL',
        [groupId],
      ),
    );
    await payouts.reverse(
      groupId,
      payout.id,
      'Prueba de reversión',
      'admin',
      new Date('2027-02-03T13:00:00Z'),
    );
    const [voided] = rowsOf<{ voided_at: Date | null }>(
      await db.query(
        'SELECT voided_at FROM personal_transactions WHERE id = $1',
        [payout.personal_transaction_id],
      ),
    );
    expect(voided.voided_at).not.toBeNull();
    expect(await income()).toEqual([]);
    // Sin la liquidación, la gestión pagada vuelve a estar en la caja del Resumen y Caro ya no tiene anticipo.
    expect(await cash()).toBe(40);
    expect(await card()).toBe(41);
    expect(await integrity()).toEqual([]);

    const redo = await payouts.runGroup(
      groupId,
      new Date('2027-02-03T14:00:00Z'),
    );
    expect(await income()).toMatchObject([
      { day: '2027-02-03', cents: 150, savings: 0, fund: 50 },
    ]);
    expect(redo).toEqual([
      expect.objectContaining({ period: '2027-01', total: 1.5 }),
    ]);
    const [fresh] = rowsOf<{
      paid_total: string;
      covered_savings: string;
      covered_fund: string;
    }>(
      await db.query(
        'SELECT paid_total, covered_savings, covered_fund FROM admin_fee_payouts WHERE group_id = $1 AND reversed_at IS NULL',
        [groupId],
      ),
    );
    expect(
      [fresh.paid_total, fresh.covered_savings, fresh.covered_fund].map(Number),
    ).toEqual([1, 0, 0.5]);
    expect(await cash()).toBe(39.5);
    expect(await card()).toBe(39.5);
    expect(await integrity()).toEqual([]);
  });
});

describeDb(
  'Pago de gestión en un grupo sin bolsas de capital (Postgres real)',
  () => {
    const db = new DatabaseService();
    const queue = {
      enqueue: jest.fn().mockResolvedValue(true),
      enqueueMedia: jest.fn().mockResolvedValue(true),
    } as unknown as NotificationQueueService;
    const charges = new ChargesService(
      db,
      queue,
      {} as unknown as HumanizationService,
    );
    const payouts = new AdminFeePayoutService(db, undefined, queue);
    let groupId: string;

    afterAll(async () => {
      await db.getPool().end();
    });

    it('toma primero de la cuota y luego del agasajo', async () => {
      await db.onModuleInit();
      const admin = rowsOf<{ id: string }>(
        await db.query(
          `INSERT INTO users (first_name, second_name, cedula, email, password, is_active) VALUES ('Admin', 'Prueba', $1, $2, 'x', true) RETURNING id`,
          [
            String(Math.floor(1e9 + Math.random() * 9e9)),
            `adm-${randomUUID().slice(0, 8)}@test.local`,
          ],
        ),
      )[0].id;
      await db.query('INSERT INTO personal_profiles (user_id) VALUES ($1)', [
        admin,
      ]);
      groupId = rowsOf<{ id: string }>(
        await db.query(
          `INSERT INTO savings_groups (name, slug, cycle_year, capital_books, modules_config) VALUES ($1, $1, 2026, false, $2) RETURNING id`,
          [
            `gestion26-${randomUUID().slice(0, 8)}`,
            JSON.stringify({
              adminFee: { enabled: true, amount: 0.5, paymentDayOfMonth: 12 },
              adminFeePayout: {
                enabled: true,
                recipientUserId: admin,
                since: '2026-03',
              },
            }),
          ],
        ),
      )[0].id;
      const eva = rowsOf<{ id: string }>(
        await db.query(
          `INSERT INTO users (first_name, second_name, cedula, email, password, is_active) VALUES ('Eva', 'Prueba', $1, $2, 'x', true) RETURNING id`,
          [
            String(Math.floor(1e9 + Math.random() * 9e9)),
            `eva-${randomUUID().slice(0, 8)}@test.local`,
          ],
        ),
      )[0].id;
      await db.query(
        'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)',
        [groupId, eva],
      );
      const insert = async (type: string, amount: number, period: string) =>
        rowsOf<{ id: string }>(
          await db.query(
            `INSERT INTO charges (group_id, user_id, type, amount, due_date, period, status) VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING id`,
            [
              groupId,
              eva,
              type,
              amount,
              new Date(`${period}-13T04:59:59.999Z`),
              period,
            ],
          ),
        )[0].id;
      const fee = await insert('fee', 0.3, '2026-03');
      const agasajo = await insert('agasajo', 10, '2026-03');
      await insert('adminFee', 0.5, '2026-02'); // antes de «desde»: nunca se toca
      const march = await insert('adminFee', 0.5, '2026-03');
      await charges.processBatchPayment({
        charges: [
          { id: fee, amount: 0.3 },
          { id: agasajo, amount: 10 },
        ],
        notes: '',
        paidAt: '2026-03-05T15:00:00Z',
        groupId,
      });

      await payouts.runGroup(groupId, new Date('2026-03-13T14:00:00Z'));
      const items = rowsOf<{
        charge_id: string;
        from_fee: string;
        from_agasajo: string;
        from_fund: string;
      }>(
        await db.query(
          'SELECT charge_id, from_fee, from_agasajo, from_fund FROM admin_fee_payout_items WHERE group_id = $1',
          [groupId],
        ),
      );
      expect(items).toEqual([
        {
          charge_id: march,
          from_fee: '0.30',
          from_agasajo: '0.20',
          from_fund: '0.00',
        },
      ]);
      expect((await loadGroupCash(db, groupId)).cash).toBeCloseTo(9.8, 2);
      expect(rowsOf(await db.query(LEDGER_INTEGRITY_SQL))).toEqual([]);

      // Cambiar la tarifa no modifica los cargos emitidos. Abril sigue pendiente al corte.
      await insert('adminFee', 0.85, '2026-04');
      await db.query(
        `UPDATE savings_groups SET modules_config=jsonb_set(modules_config,'{adminFee,amount}','1.25') WHERE id=$1`,
        [groupId],
      );
      const april = new Date('2026-04-13T13:00:00Z');
      expect(await payouts.runGroup(groupId, april)).toEqual([
        expect.objectContaining({ period: '2026-04', total: 0.85 }),
      ]);
      expect(await payouts.runGroup(groupId, april)).toEqual([]);
      const overview = await payouts.overview(groupId, april);
      expect(overview.payouts[0]).toMatchObject({
        total: 0.85,
        paid: 0,
        coveredSavings: 0.85,
        paidOn: '2026-04-13',
      });
    });
  },
);
