import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { ChargesController } from '../src/charges/charges.controller';
import { CashStatementService } from '../src/charges/cash-statement.service';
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

    async function receipt(amount: string) {
        const intakeId = randomUUID();
        const transactionId = String(Math.floor(1e10 + Math.random() * 9e10));
        const text = 'BANCO PICHINCHA\n¡Transferencia exitosa!\n$ ' + amount + '\nN. de comprobante\n' + transactionId;
        await db.query(
            'INSERT INTO whatsapp_receipt_intakes (id, message_id, phone, image_path) VALUES ($1,$2,$3,$4)',
            [intakeId, randomUUID(), '593991234567', '/tmp/test.jpg'],
        );
        await db.query(
            `INSERT INTO shadow_voucher_decisions (intake_id, phone_match_count, matched_user_id, matched_group_id,
                parsed_transaction_id, parsed_bank_name, parsed_amount, raw_ocr_text)
             VALUES ($1,1,$2,$3,$4,'Banco Pichincha',$5,$6)`,
            [intakeId, ana, groupId, transactionId, amount, text],
        );
        return { intakeId, transactionId, bankName: 'Banco Pichincha' };
    }

    it('revalida permisos al volver a consultar la ficha y al confirmar un pago', async () => {
        const guard = new RolesGuard(new Reflector(), db);
        const other = 'otro-' + randomUUID();
        const otherId = (await db.query('INSERT INTO savings_groups (name, slug, cycle_year) VALUES ($1,$1,2026) RETURNING id', [other])).rows[0].id;
        await db.query('INSERT INTO group_members (group_id,user_id) VALUES ($1,$2)', [otherId, ana]);
        const body = { ...await payment('2026-07'), ...await receipt('12.35') };
        const access = (id: string, pay = false) => {
            const request = { user: { role: 'user', sub: ana }, params: { groupId: id }, body: { ...body, groupId: id } };
            const route = pay ? ChargesController.prototype.batchPay : ChargesController.prototype.getMemberReport;
            return guard.canActivate(new ExecutionContextHost([request], ChargesController, route));
        };
        const grant = (enabled: boolean) => db.query(
            'UPDATE group_members SET is_group_admin=$3 WHERE group_id=$1 AND user_id=$2', [groupId, ana, enabled],
        );
        await grant(true);
        await expect(access(groupId)).resolves.toBe(true);
        await expect(access(groupId, true)).resolves.toBe(true);
        await expect(access(otherId)).rejects.toMatchObject({ status: 403 });
        await expect(access(otherId, true)).rejects.toMatchObject({ status: 403 });
        await grant(false);
        await expect(access(groupId)).rejects.toMatchObject({ status: 403 });
        await expect(access(groupId, true)).rejects.toMatchObject({ status: 403 });
    });

    it('rechaza el cambio de un centavo en el comprobante individual sin reservar el intento', async () => {
        const dto = { ...await payment('2026-08'), ...await receipt('12.35') };
        await db.query(`UPDATE shadow_voucher_decisions SET parsed_amount=12.36,
            raw_ocr_text=replace(raw_ocr_text,'12.35','12.36') WHERE intake_id=$1`, [dto.intakeId]);
        await expect(charges.processBatchPayment(dto)).rejects.toMatchObject({ status: 409 });
        expect((await db.query('SELECT voucher_id FROM whatsapp_receipt_intakes WHERE id=$1', [dto.intakeId])).rows).toEqual([{ voucher_id: null }]);
        expect((await db.query('SELECT 1 FROM mobile_payment_attempts WHERE attempt_id=$1', [dto.attemptId])).rows).toHaveLength(0);
    });

    it('rechaza una referencia diferente aunque coincidan banco, socio e importe', async () => {
        const dto = { ...await payment('2026-11'), ...await receipt('12.35') };
        await expect(charges.processBatchPayment({ ...dto, transactionId: 'otra' })).rejects.toMatchObject({ status: 409 });
    });

    it('permite el importe manual cuando las dos lecturas de la foto discrepan', async () => {
        const dto = { ...await payment('2026-12'), ...await receipt('12.36') };
        await db.query(`UPDATE shadow_voucher_decisions SET diagnosis=$2 WHERE intake_id=$1`,
            [dto.intakeId, { evidence: { amountSecondReading: 12.37 } }]);
        await expect(charges.processBatchPayment(dto)).resolves.toMatchObject({ success: true });
    });

    it('aplica el segundo comprobante, vuelve a leer Caja y retira el ingreso al anularlo', async () => {
        const cash = new CashStatementService(db);
        const year = () => cash.getWithReversals(groupId, 2026);
        const before = await year();
        const first = await receipt('12.35');
        const second = await receipt('12.35');
        const dto = { ...await payment('2026-09'), ...second };
        const { voucherId } = await charges.processBatchPayment(dto);
        const linked = async (id: string) => (await db.query('SELECT voucher_id FROM whatsapp_receipt_intakes WHERE id=$1', [id])).rows[0].voucher_id;
        expect(await linked(first.intakeId)).toBeNull();
        expect(await linked(second.intakeId)).toBe(voucherId);
        await expect(charges.processBatchPayment({ ...await payment('2026-10'), ...second })).rejects.toMatchObject({ status: 409 });
        const paid = await year();
        expect(paid.balance).toBeCloseTo(before.balance + 12.35, 2);
        expect(paid.entries).toContainEqual(expect.objectContaining({ id: 'v:' + voucherId, amount: 12.35 }));
        const scope = { groupId, userId: ana };
        const { revision } = await charges.previewReversal(voucherId, scope);
        await charges.deleteVoucherById(voucherId, 'Anulación de prueba', ana, { ...scope, revision });
        const after = await year();
        expect(after.balance).toBe(before.balance);
        expect(after.entries).toEqual(before.entries);
        expect(after.reversals).toHaveLength(before.reversals.length + 1);
        expect(await linked(first.intakeId)).toBeNull();
    });
});
