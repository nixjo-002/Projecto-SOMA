import { randomUUID } from 'crypto';
import { DatabaseService } from '../src/database.service';
import { rowsOf } from '../src/capital/group-cash';
import { ChargesService } from '../src/charges/charges.service';
import type { NotificationQueueService } from '../src/notifications/notification-queue.service';
import type { HumanizationService } from '../src/humanization/humanization.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Intentos de pago móvil (Postgres real)', () => {
    const db = new DatabaseService();
    const queue = { enqueue: jest.fn().mockResolvedValue(true), enqueueMedia: jest.fn().mockResolvedValue(true) } as unknown as NotificationQueueService;
    const charges = new ChargesService(db, queue, {} as unknown as HumanizationService);
    let groupId: string;
    let ana: string;

    const charge = async (type: string, amount: number, period: string) => rowsOf<{ id: string }>(await db.query(
        `INSERT INTO charges (group_id, user_id, type, amount, due_date, period, status) VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING id`,
        [groupId, ana, type, amount, `${period}-16T04:59:59.999Z`, period],
    ))[0].id;

    beforeAll(async () => {
        await db.onModuleInit();
        const name = `caja-${randomUUID().slice(0, 8)}`;
        groupId = rowsOf<{ id: string }>(await db.query(
            `INSERT INTO savings_groups (name, slug, cycle_year) VALUES ($1, $1, 2026) RETURNING id`, [name],
        ))[0].id;
        ana = rowsOf<{ id: string }>(await db.query(
            `INSERT INTO users (first_name, second_name, cedula, email, password, is_active, telefono)
             VALUES ('ANA', 'pérez', $1, $2, 'x', true, '0991234567') RETURNING id`,
            [String(Math.floor(1e9 + Math.random() * 9e9)), `ana-${randomUUID().slice(0, 8)}@test.local`],
        ))[0].id;
        await db.query('INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)', [groupId, ana]);

    });
    afterAll(async () => { await db.getPool().end(); });

    const payment = async (period: string) => ({
        groupId, expectedMemberId: ana, attemptId: randomUUID(), notes: '',
        paidAt: '2026-01-01T14:00:00Z',
        charges: [{ id: await charge('fee', 20, period), amount: 12.35, expectedBaseCents: 2000, expectedFineCents: 0 }],
    });

    it('dos envíos y una respuesta perdida dejan un único pago y un resultado consultable', async () => {
        const dto = await payment('2026-03');
        const results = await Promise.allSettled([charges.processBatchPayment(dto), charges.processBatchPayment(dto)]);
        expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
        const check = await charges.checkPaymentAttempt(groupId, ana, dto.attemptId);
        expect(check).toMatchObject({ status: 'applied', total: 1235 });
        expect(await charges.checkPaymentAttempt(groupId, ana, dto.attemptId)).toEqual(check);
        await expect(charges.checkPaymentAttempt(groupId, randomUUID(), dto.attemptId)).rejects.toThrow();
        const allocations = await db.query('SELECT voucher_id FROM voucher_allocations WHERE charge_id = $1', [dto.charges[0].id]);
        expect(allocations.rows).toEqual([{ voucher_id: check.voucherId }]);
    });

    it('la anulación conserva la clave y no permite volver a cobrar', async () => {
        const dto = await payment('2026-06');
        const { voucherId } = await charges.processBatchPayment(dto);
        await charges.deleteVoucherById(voucherId, 'Anulación de prueba');
        expect(await charges.checkPaymentAttempt(groupId, ana, dto.attemptId)).toEqual({ status: 'reversed' });
        await expect(charges.processBatchPayment(dto)).rejects.toThrow('Intento cerrado');
    });

    it('si la comprobación llega primero, el envío tardío no puede cobrar', async () => {
        const dto = await payment('2026-04');
        expect(await charges.checkPaymentAttempt(groupId, ana, dto.attemptId)).toEqual({ status: 'closed' });
        await expect(charges.processBatchPayment(dto)).rejects.toThrow('Intento cerrado');
    });

    it('un cambio de saldo revierte también la reserva del intento', async () => {
        const dto = await payment('2026-05');
        dto.charges[0].expectedBaseCents = 1900;
        await expect(charges.processBatchPayment(dto)).rejects.toThrow('saldo');
        const attempts = await db.query('SELECT 1 FROM mobile_payment_attempts WHERE attempt_id = $1', [dto.attemptId]);
        expect(attempts.rows).toHaveLength(0);
    });
});
