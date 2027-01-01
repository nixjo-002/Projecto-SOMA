import { PGlite } from '@electric-sql/pglite';
import { ExtraSavingsService } from './extra-savings.service';

describe('Retiros de ahorro extra por grupo', () => {
  const id = (n: number) =>
    '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const group = id(801);
  const other = id(802);
  const db = new PGlite();
  const capital = { loadBooks: () => Promise.resolve({ members: {} }) };
  const service = new ExtraSavingsService(
    db as never,
    {} as never,
    capital as never,
    {} as never,
  );

  beforeAll(async () => {
    await db.exec(`
      CREATE TABLE savings_groups(id uuid PRIMARY KEY, name text, cycle_year int, capital_books boolean, modules_config jsonb);
      CREATE TABLE users(id uuid PRIMARY KEY, first_name text, middle_name text, second_name text, second_last_name text);
      CREATE TABLE extra_savings_withdrawals(id uuid PRIMARY KEY, group_id uuid, user_id uuid, status text,
        created_at timestamptz, requested_amount numeric, approved_amount numeric, reason text, decision_note text,
        decided_at timestamptz, closed_at timestamptz);
      CREATE TABLE extra_savings_withdrawal_deliveries(id uuid, group_id uuid, user_id uuid, withdrawal_id uuid,
        amount numeric, delivered_at timestamptz, method text, reference text);
      INSERT INTO savings_groups(id) VALUES ('${group}'), ('${other}');
      INSERT INTO users(id,first_name,second_name) SELECT ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid,
        'Ana','Vera' FROM generate_series(1,405) i;
      INSERT INTO extra_savings_withdrawals(id,group_id,user_id,status,created_at,requested_amount,approved_amount)
        SELECT id, '${group}', id, CASE WHEN id <= '${id(210)}' THEN 'approved' ELSE 'delivered' END,
          '2026-12-31 00:00:00.000001+00', 10,10 FROM users;
      INSERT INTO extra_savings_withdrawal_deliveries VALUES
        (gen_random_uuid(),'${group}','${id(1)}','${id(1)}',2.75,now(),'cash',null);
    `);
  }, 30000);
  afterAll(async () => {
    await db.close();
  });

  it('recorre 405 retiros con fechas iguales sin perder filas entre estados', async () => {
    const first = await service.listWithdrawals(group);
    const second = await service.listWithdrawals(group, undefined, {
      after: first[199].id,
      bucket: 'open',
    });
    const third = await service.listWithdrawals(group, undefined, {
      after: second[199].id,
      bucket: 'closed',
    });
    expect([first.length, second.length, third.length]).toEqual([200, 200, 5]);
    expect(
      new Set([...first, ...second, ...third].map((row) => row.id)).size,
    ).toBe(405);
    expect(first[0].id).toBe(id(210));
    expect(second[9]).toMatchObject({
      id: id(1),
      name: 'Vera - Ana',
      remaining: 7.25,
      delivered: 2.75,
    });
    expect(second[9].deliveries).toHaveLength(1);
  });
  it('abre el historial sin recorrer los pendientes y pagina cada lista por separado', async () => {
    const history = await service.listWithdrawals(group, undefined, {
      only: 'closed',
    });
    expect(history).toHaveLength(195);
    expect(history[0].id).toBe(id(405));
    const pending = await service.listWithdrawals(group, undefined, {
      after: id(11),
      bucket: 'open',
      only: 'open',
    });
    expect(pending).toHaveLength(10);
    expect(pending[9].id).toBe(id(1));
    await expect(
      service.listWithdrawals(group, undefined, {
        after: id(11),
        bucket: 'closed',
        only: 'open',
      }),
    ).rejects.toThrow('inicio');
  });
  it('busca el retiro fuera de la primera página y restringe grupo y titular', async () => {
    const query = { id: id(1) };
    expect(await service.listWithdrawals(group, undefined, query)).toHaveLength(
      1,
    );
    expect(await service.listWithdrawals(other, undefined, query)).toEqual([]);
    expect(await service.listWithdrawals(group, id(2), query)).toEqual([]);
    await expect(
      service.listWithdrawals(group, undefined, { after: id(1) }),
    ).rejects.toThrow('inicio');
  });
});
