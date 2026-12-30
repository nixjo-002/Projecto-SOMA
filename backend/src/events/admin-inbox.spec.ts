import { PGlite } from '@electric-sql/pglite';
import { adminInboxSql } from './admin-inbox';

it('separa pendientes de actividad reciente y respeta el ciclo y las bajas', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE TABLE savings_groups(id uuid PRIMARY KEY,slug text,name text,modules_config jsonb,cycle_year integer);
      INSERT INTO savings_groups SELECT gen_random_uuid(),'activo','Grupo','{"loans":{"enabled":true}}',2027;
      INSERT INTO savings_groups SELECT gen_random_uuid(),'otro','Otro','{}',2027;
      CREATE TABLE loan_requests(id text, group_id uuid,created_at timestamptz,status text);
      INSERT INTO loan_requests SELECT 'new',id,now(),'pending' FROM savings_groups;
      INSERT INTO loan_requests SELECT 'old',id,now()-interval '1 day','pending' FROM savings_groups;
      CREATE TABLE soma_renewals(id text,submitted timestamptz,reviewed timestamptz);
      INSERT INTO soma_renewals VALUES ('done',now(),now()),('check',now(),null);
      CREATE TABLE whatsapp_receipt_intakes(id text,received_at timestamp,processed_at timestamp,processing_error text,voucher_id uuid,dismissed_at timestamp,false_positive boolean default false);
      CREATE TABLE shadow_voucher_decisions(intake_id text);
      INSERT INTO whatsapp_receipt_intakes(id,received_at,processed_at,voucher_id) VALUES
        ('wait',now(),null,null),('paid',now(),now(),gen_random_uuid()),('open',now(),now(),null);
      CREATE TABLE vouchers(id text,group_id uuid,date timestamp,created_at timestamp);
      INSERT INTO vouchers SELECT 'cash',id,'2027-01-01',now() FROM savings_groups WHERE slug='activo';
      INSERT INTO vouchers SELECT 'wrong',id,'2026-01-01',now() FROM savings_groups;
      CREATE TABLE liquidity_movements(id text,group_id uuid,period text,created_at timestamp);
      INSERT INTO liquidity_movements SELECT 'out',id,'2027-02',now()-interval '1 hour' FROM savings_groups WHERE slug='activo';
      INSERT INTO liquidity_movements SELECT 'past',id,'2027-02',now()-interval '25 hours' FROM savings_groups;
      CREATE TABLE users(id uuid,first_name text,middle_name text,second_name text,second_last_name text);
      INSERT INTO users(id,first_name,second_name) VALUES(gen_random_uuid(),'Ana','Luna');
      ALTER TABLE soma_renewals ADD COLUMN target uuid, ADD COLUMN cents int DEFAULT 375, ADD COLUMN plan text DEFAULT 'business';
      ALTER TABLE loan_requests ADD COLUMN user_id uuid, ADD COLUMN amount numeric DEFAULT 250;
      UPDATE loan_requests SET user_id=(SELECT id FROM users);
      ALTER TABLE vouchers ADD COLUMN amount numeric DEFAULT 30;
      ALTER TABLE liquidity_movements ADD COLUMN amount numeric DEFAULT 7, ADD COLUMN owner_id uuid, ADD COLUMN type text DEFAULT 'out';
    `);
    const { rows } = await db.query(adminInboxSql);
    expect(rows).toHaveLength(4);
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          topic: 'cash',
          total: 2,
          slug: 'activo',
          amount: 30,
          operation: 'payment',
        }),
        expect.objectContaining({ topic: 'receipts', first: 'open', total: 1 }),
        expect.objectContaining({
          topic: 'services',
          first: 'check',
          amount: 3.75,
          total: 1,
        }),
        expect.objectContaining({
          topic: 'loans',
          first: 'old',
          person: 'Luna - Ana',
          amount: 250,
          newest: 'new',
          total: 2,
        }),
      ]),
    );
    await db.exec(`UPDATE loan_requests SET status='approved';
      UPDATE soma_renewals SET reviewed=now();
      UPDATE whatsapp_receipt_intakes SET dismissed_at=now();`);
    expect((await db.query(adminInboxSql)).rows).toEqual([
      expect.objectContaining({ topic: 'cash' }),
    ]);
  } finally {
    await db.close();
  }
}, 30000);
