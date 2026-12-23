import { randomUUID } from 'crypto';
import { DatabaseService } from '../src/database.service';
import { rowsOf } from '../src/capital/group-cash';
import type { ChargesReportsService } from '../src/charges/charges-reports.service';
import { PersonalManagementService } from '../src/personal-management/personal-management.service';

// Un movimiento anotado sin internet en la app llega con su `requestId` (docs/app-sin-internet.md):
// si el celular lo manda dos veces (la primera respuesta se perdió), queda uno solo, también si los
// dos envíos llegan a la vez.
const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Gestión personal: movimiento con requestId (Postgres real)', () => {
    const db = new DatabaseService();
    const service = new PersonalManagementService(db, {} as unknown as ChargesReportsService);
    let userId: string;

    beforeAll(async () => {
        await db.onModuleInit();
        userId = rowsOf<{ id: string }>(await db.query(
            `INSERT INTO users (first_name, second_name, cedula, email, password, is_active, telefono)
             VALUES ('Luis', 'Prueba', $1, $2, 'x', true, '0991234568') RETURNING id`,
            [String(Math.floor(1e9 + Math.random() * 9e9)), `luis-${randomUUID().slice(0, 8)}@test.local`],
        ))[0].id;
        await service.createProfile(userId, { openingBalance: 100, openingBalanceDate: '2026-01-01' });
    });
    afterAll(async () => { await db.getPool().end(); });

    const count = async () => Number(rowsOf<{ n: string }>(await db.query('SELECT COUNT(*) AS n FROM personal_transactions WHERE user_id = $1', [userId]))[0].n);

    it('el mismo requestId no duplica el movimiento', async () => {
        const requestId = randomUUID();
        const body = { kind: 'expense' as const, amount: 12.5, occurredOn: '2026-03-02', description: 'Almuerzo', requestId };
        const first = await service.createTransaction(userId, body, 'prueba');
        const again = await service.createTransaction(userId, body, 'prueba');
        expect(again.id).toBe(first.id);
        expect(await count()).toBe(1);
    });

    it('dos envíos a la vez dejan uno solo', async () => {
        const requestId = randomUUID();
        const body = { kind: 'income' as const, amount: 30, occurredOn: '2026-03-03', description: 'Venta', requestId };
        const [a, b] = await Promise.all([service.createTransaction(userId, body, 'prueba'), service.createTransaction(userId, body, 'prueba')]);
        expect(a.id).toBe(b.id);
        expect(await count()).toBe(2);
    });

    it('sin requestId se crea como siempre', async () => {
        await service.createTransaction(userId, { kind: 'expense', amount: 1, occurredOn: '2026-03-04', description: 'Pan' }, 'prueba');
        await service.createTransaction(userId, { kind: 'expense', amount: 1, occurredOn: '2026-03-04', description: 'Pan' }, 'prueba');
        expect(await count()).toBe(4);
    });

    it('anula una sola vez, conserva la auditoría y el reenvío no revive el gasto', async () => {
        const dto = { kind: 'expense' as const, amount: 6, occurredOn: '2026-03-05', description: 'Error', requestId: randomUUID() };
        const { id } = await service.createTransaction(userId, dto, userId);
        await expect(service.voidTransaction(randomUUID(), id, userId)).rejects.toThrow();
        const results = await Promise.allSettled([1, 2].map(() => service.voidTransaction(userId, id, userId)));
        expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
        expect(await service.createTransaction(userId, dto, userId)).toMatchObject({ id, voided_by: userId });
    });

    it('el cobro mensual acredita una sola vez y no se anula como registro manual', async () => {
        const o = await service.createObligation(userId, {
            kind: 'income', frequency: 'monthly', dayOfMonth: 31, amount: 120, dueOn: '2026-01-31', description: 'Ingreso',
        }, userId);
        await service.confirmObligation(userId, o.id, '2026-01-31', userId);
        await expect(service.confirmObligation(userId, o.id, '2026-01-31', userId)).rejects.toThrow();
        const result = await db.query(`SELECT t.id, t.kind, o.due_on::text AS next FROM personal_obligations o
            JOIN personal_obligation_payments p ON p.obligation_id=o.id JOIN personal_transactions t ON t.id=p.transaction_id
            WHERE o.id=$1`, [o.id]);
        expect(result.rows).toMatchObject([{ kind: 'income', next: '2026-02-28' }]);
        await expect(service.voidTransaction(userId, rowsOf<{ id: string }>(result)[0].id, userId)).rejects.toThrow();
    });
});
