import { PGlite } from '@electric-sql/pglite';
import type { MigrationBuilder } from 'node-pg-migrate';
import { up } from '../../migrations/1798333600000_mobile-notices';
import { envelope, MobilePush } from './mobile-push';
import { memberActivitySql } from '../groups/member-activity';
import { randomUUID } from 'node:crypto';
import type { DatabaseService } from '../database.service';

it('separa socios, agrupa cuotas, revalida sesión y descarta avisos obsoletos', async () => {
  const db = new PGlite();
  const send = jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(new Response('{}'));
  try {
    let ddl = '';
    up({
      sql: (text: string) => {
        ddl = text;
      },
    } as MigrationBuilder);
    await db.exec(
      `
 CREATE TABLE users(id uuid primary key);
 CREATE TABLE savings_groups(id uuid primary key);
 CREATE TABLE group_members(user_id uuid,group_id uuid);
 CREATE TABLE auth_active_sessions(subject text primary key,session_id uuid,expires_at timestamptz);
 CREATE TABLE charges(id uuid primary key,user_id uuid,group_id uuid);
 ALTER TABLE charges ADD COLUMN type text DEFAULT 'fee', ADD COLUMN period text, ADD COLUMN due_date date, ADD COLUMN loan_id uuid;
 CREATE TABLE vouchers(id uuid primary key,group_id uuid,created_at timestamp default now());
 CREATE TABLE voucher_allocations(voucher_id uuid,charge_id uuid,amount numeric,fine_amount numeric);
 CREATE TABLE loan_requests(id uuid primary key,user_id uuid,group_id uuid,status text,amount numeric,term_months int,approved_amount numeric,approved_term_months int,loan_id uuid,created_at timestamptz default now(),resolved_at timestamptz);
 CREATE TABLE whatsapp_receipt_intakes(id uuid default gen_random_uuid(),voucher_id uuid,message_id text,false_positive boolean default false,
 dismissed_at timestamp,processed_at timestamp,received_at timestamp default now(),processing_attempts int,processing_error text,processing_lease_until timestamp);
 ` + ddl,
    );
    const service = new MobilePush({
      query: async (sql: string, args: unknown[]) => {
        const result = await db.query(sql, args);
        return { ...result, rowCount: result.rows.length };
      },
    } as unknown as DatabaseService);
    Object.assign(service, {
      auth: { getAccessToken: () => Promise.resolve('fake') },
      project: 'test',
    });
    const a = randomUUID(),
      b = randomUUID(),
      club = randomUUID(),
      v = randomUUID(),
      sid = randomUUID();
    await db.exec(`
 INSERT INTO users VALUES ('${a}'),('${b}');
 INSERT INTO savings_groups VALUES ('${club}');
 INSERT INTO group_members SELECT id,'${club}' FROM users;
 INSERT INTO auth_active_sessions SELECT id::text,'${sid}',now()+interval '1 hour' FROM users;
 INSERT INTO charges SELECT gen_random_uuid(),user_id,group_id FROM group_members CROSS JOIN generate_series(1,3);
 INSERT INTO vouchers(id,group_id) VALUES ('${v}','${club}');`);
    for (const sub of [a, b])
      await service.configure(
        { sub, role: 'user', sid },
        { loans: true, payments: true, token: sub },
      );
    await db.exec(`
 UPDATE charges SET period=CASE WHEN user_id='${a}' THEN '2026-12' ELSE '2027-01' END;
 UPDATE charges SET period='2026-11' WHERE id=(SELECT id FROM charges WHERE user_id='${a}' LIMIT 1);
 INSERT INTO voucher_allocations SELECT '${v}',id,1 FROM charges;
 INSERT INTO whatsapp_receipt_intakes(voucher_id,message_id) VALUES ('${v}','mobile:${a}:${club}:xyz');
 INSERT INTO loan_requests(id,user_id,group_id,status) SELECT gen_random_uuid(),id,'${club}','pending' FROM users;
 UPDATE loan_requests SET status='approved',approved_amount=500,approved_term_months=4,loan_id=gen_random_uuid();
 UPDATE charges SET type='fine' WHERE user_id='${b}';
 UPDATE voucher_allocations SET fine_amount=0.25 WHERE charge_id IN (SELECT id FROM charges WHERE user_id='${a}');
 UPDATE auth_active_sessions SET expires_at=now() WHERE subject='${b}';`);
    const activity = async (id: string) =>
      (
        await db.query<{ kind: string }>(
          memberActivitySql + ' SELECT kind FROM events ORDER BY kind',
          [id],
        )
      ).rows.map((r) => r.kind);
    const entries = async (id: string) =>
      (
        await db.query<{ entries: { kind: string; parts: unknown }[] }>(
          memberActivitySql + ' SELECT entries FROM activity',
          [id],
        )
      ).rows[0].entries;
    const own = await entries(a);
    expect(own.find((e) => e.kind === 'receipt_registered')).toMatchObject({ periods: ['2026-11', '2026-12'] });
    expect((await entries(b)).find((e) => e.kind === 'payment_registered')).toMatchObject({ periods: ['2027-01'] });
    expect(own.find((e) => e.kind === 'receipt_registered')?.parts).toEqual([
      { type: 'fee', amount: 2.25 },
      { type: 'fine', amount: 0.75 },
    ]);
    expect(own.find((e) => e.kind === 'loan_approved')).toMatchObject({
      amount: 500,
      months: 4,
    });
    expect(
      (await entries(b)).find((e) => e.kind === 'payment_registered')?.parts,
    ).toEqual([{ type: 'fine', amount: 3 }]);
    expect(await activity(a)).toEqual(['loan_approved', 'receipt_registered']);
    expect(await activity(b)).toEqual(['loan_approved', 'payment_registered']);
    expect(
      (await db.query('SELECT * FROM mobile_push_queue')).rows,
    ).toHaveLength(4);
    await service.deliver();
    expect(send).toHaveBeenCalledTimes(2);
    for (const [, options] of send.mock.calls) {
      const { message } = JSON.parse(options?.body as string) as ReturnType<
        typeof envelope
      >;
      expect(message.token).toBe(a);
      expect(message.data.club).toBe(club);
      expect(message).not.toHaveProperty('notification');
      expect(message.android).toEqual({ priority: 'HIGH', ttl: '3600s' });
      expect(message.data.channelId).toBe(message.data.category);
      expect(message.data.tag).toMatch(/^soma-/);
      expect(message.data.title).toBe(
        message.data.category === 'payments'
          ? 'Pago registrado'
          : 'Préstamo aprobado',
      );
      expect(message.data.message).toBeTruthy();
      expect(JSON.stringify(message.data)).not.toContain(a);
    }
    await db.exec(
      "UPDATE loan_requests SET status='rejected'; DELETE FROM loan_requests",
    );
    await service.deliver();
    expect(send).toHaveBeenCalledTimes(2);
    await service.configure(
      { sub: a, role: 'user', sid },
      { loans: false, payments: false },
    );
    expect(
      (await db.query('SELECT * FROM mobile_push_queue WHERE subject=$1', [a]))
        .rows,
    ).toHaveLength(0);
  } finally {
    send.mockRestore();
    await db.close();
  }
}, 30000);
