import { CashStatementService } from '../src/charges/cash-statement.service';
import { ChargesReportsService } from '../src/charges/charges-reports.service';
import { randomUUID } from 'crypto';
import { DatabaseService } from '../src/database.service';
import { ChargesService } from '../src/charges/charges.service';
import { rowsOf } from '../src/capital/group-cash';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Pago familiar manual desde la APK', () => {
  const db = new DatabaseService();
  const service = new ChargesService(db, {} as never, {} as never);
  const insert = async (sql: string, values: string[]) =>
    rowsOf<{ id: string }>(await db.query(sql + ' RETURNING id', values))[0].id;

  beforeAll(async () => { await db.onModuleInit(); });
  afterAll(async () => { await db.getPool().end(); });

  it('revalida vínculos y saldos, revierte todo y evita cobros concurrentes duplicados', async () => {
    const groupId = await insert(
      'INSERT INTO savings_groups(name,slug,cycle_year,capital_books,modules_config) VALUES ($1,$1,2026,false,$2)',
      ['demo-' + randomUUID().slice(0, 8), JSON.stringify({ fees: { fineType: 'none' } })],
    );
    const member = async (head?: string) => {
      const id = await insert(
        "INSERT INTO users(first_name,second_name,cedula,email,password,is_active) VALUES ('Ana','Prueba',$1,$2,'x',true)",
        [String(Math.floor(1e9 + Math.random() * 9e9)), randomUUID() + '@test.local'],
      );
      await db.query('INSERT INTO group_members(group_id,user_id,family_head_id) VALUES ($1,$2,$3)', [groupId, id, head ?? null]);
      return id;
    };
    const charge = async (owner: string, day = '12') => ({
      id: await insert(
        "INSERT INTO charges(group_id,user_id,type,amount,due_date,period,status,paid_amount) VALUES ($1,$2,'fee',20,$3,$4,'pending',0)",
        [groupId, owner, (day === '20' ? '2026-12-' : '2026-11-') + day + 'T12:00:00Z', day === '20' ? '2026-12' : '2026-11'],
      ),
      expectedOwnerId: owner, amount: 20, expectedBaseCents: 2000, expectedFineCents: 0,
    });
    const head = await member();
    const child = await member(head);
    const own = await charge(head);
    const other = await charge(child);
    const sibling = await member(head);
    await charge(sibling);
    await charge(head, '20');
    const pay = (charges = [own, other]) => service.processBatchPayment({
      groupId, expectedMemberId: head, expectedFamilyHeadId: head, charges, notes: '', paidAt: '2026-12-12T16:00:00Z',
    });
    const conflict = { status: 409 };
    await expect(pay([other])).rejects.toMatchObject(conflict);
    await expect(pay([{ ...own, amount: 19 }, other])).rejects.toMatchObject(conflict);
    const link = (id: string | null) => db.query(
      'UPDATE group_members SET family_head_id=$3 WHERE group_id=$1 AND user_id=$2', [groupId, child, id],
    );
    await link(null);
    await expect(pay()).rejects.toMatchObject(conflict);
    await link(head);
    await expect(pay([own, { ...other, expectedBaseCents: 2100 }])).rejects.toMatchObject(conflict);
    const balances = async () => rowsOf<{ id: string }>(await db.query(
      "SELECT id FROM charges WHERE group_id=$1 AND status='paid'", [groupId],
    )).map(row => row.id).sort();
    expect(await balances()).toEqual([]);
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(await balances()).toEqual([own.id, other.id].sort());
    await link(null);
    const reports = new ChargesReportsService(db);
    expect((await reports.getMemberReport(groupId, head)).shared).toBeUndefined();
    const history = await reports.getMemberReport(groupId, head, true);
    expect(history.shared).toMatchObject([{ user_id: child, type: 'fee', period: '2026-11' }]);
    expect((await reports.getMemberReport(groupId, child, true)).shared).toMatchObject([{ user_id: head }]);
    expect((await reports.getMemberReport(await insert(
      'INSERT INTO savings_groups(name,slug,cycle_year) VALUES ($1,$1,2026)', [randomUUID()],
    ), head, true)).shared).toEqual([]);
    expect(rowsOf(await db.query('SELECT amount::float8 FROM vouchers WHERE group_id=$1', [groupId]))).toEqual([{ amount: 40 }]);
    const voucher = rowsOf<{ id: string }>(await db.query('SELECT id FROM vouchers WHERE group_id=$1', [groupId]))[0].id;
    const payment = await reports.movementPayment(groupId, voucher);
    expect(Number(payment.total)).toBe(40);
    expect(payment.lines.map(line => line.member).sort()).toEqual([head, child].sort());
    expect(payment.lines.map(line => line.amount)).toEqual([20, 20]);
    await expect(reports.movementPayment(randomUUID(), voucher)).rejects.toMatchObject({ status: 404 });
    const scope = { groupId, userId: head };
    await expect(service.previewReversal(voucher, { ...scope, userId: randomUUID() })).rejects.toMatchObject({ status: 404 });
    await expect(service.previewReversal(voucher, { ...scope, groupId: randomUUID() })).rejects.toMatchObject({ status: 404 });
    const preview = await service.previewReversal(voucher, scope);
    expect(preview.total).toBe(40);
    expect(preview.lines).toHaveLength(2);
    for (const line of preview.lines) expect(line).toMatchObject({ before: 0, after: 20, fine: 0 });
    const reverse = (reason = 'Transferencia duplicada') =>
      service.deleteVoucherById(voucher, reason, head, { ...scope, revision: preview.revision });
    await expect(reverse('      ')).rejects.toMatchObject({ status: 400 });
    await db.query("UPDATE charges SET amount=25,status='partial' WHERE id=$1", [other.id]);
    await expect(reverse()).rejects.toMatchObject(conflict);
    expect((await service.previewReversal(voucher, scope)).lines).toContainEqual(
      expect.objectContaining({ userId: child, before: 5, after: 25 }),
    );
    await db.query("UPDATE charges SET amount=20,status='paid' WHERE id=$1", [other.id]);
    // La multa ya está incluida en el abono. Solo la base vuelve al saldo pendiente.
    // Otras pruebas consultan la integridad de todo el libro en paralelo.
    // Publicar la multa y su asignación en una sola sentencia, también al restaurar.
    const setFine = (fine: number) => db.query(
      `WITH changed AS (
         UPDATE charges SET amount=20-$2::numeric, fine_amount=$2::numeric WHERE id=$1 RETURNING id
       )
       UPDATE voucher_allocations SET fine_amount=$2::numeric WHERE charge_id IN (SELECT id FROM changed)`,
      [other.id, fine],
    );
    await setFine(1);
    expect((await service.previewReversal(voucher, scope)).lines).toContainEqual(
      expect.objectContaining({ userId: child, amount: 20, fine: 1, before: 0, after: 19 }),
    );
    await setFine(0);
    jest.spyOn(service as unknown as { notifyVoucherDeletedByPhone: () => Promise<void> }, 'notifyVoucherDeletedByPhone').mockResolvedValue(undefined);
    const attempts = await Promise.allSettled([reverse(), reverse()]);
    expect(attempts.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(await balances()).toEqual([]);
    const audit = rowsOf(await db.query('SELECT amount::float8,reason FROM voucher_deletions WHERE voucher_id=$1', [voucher]));
    expect(audit).toEqual(Array(2).fill({ amount: 20, reason: 'Transferencia duplicada' }));
    await expect(reports.movementPayment(groupId, voucher)).rejects.toMatchObject({ status: 404 });
    const historyAfter = await reports.getMemberReport(groupId, child, true);
    expect(historyAfter.reversals).toMatchObject([
      { own: true, actor_name: 'Prueba - Ana', reason: 'Transferencia duplicada', voucher_id: voucher },
      { own: false, actor_name: 'Prueba - Ana', voucher_id: voucher },
    ]);
    expect((await reports.getMemberReport(groupId, sibling, true)).reversals).toEqual([]);
    expect((await reports.getMemberReport(groupId, head)).reversals).toBeUndefined();
    await db.query(`INSERT INTO voucher_deletions(voucher_id,group_id,user_id,amount,reason,deleted_by,deleted_at)
      VALUES ($1,$2,$3,5,'Error de registro','admin', $4::timestamptz)`,
    [randomUUID(), groupId, child, '2026-01-02T03:30:00Z']);
    expect((await reports.getMemberReport(groupId, child, true)).reversals).toContainEqual(
      expect.objectContaining({ actor_name: 'Administración SOMA', local_time: '2026-01-01 22:30' }),
    );
    const cash = new CashStatementService(db);
    const year = await cash.getWithReversals(groupId, 2026);
    expect(year.reversals).toHaveLength(3);
    expect(year.balance).toBe(0);
    expect(year.entries).toEqual([]);
    expect(await cash.getYear(groupId, 2026)).not.toHaveProperty('reversals');
  });
});
