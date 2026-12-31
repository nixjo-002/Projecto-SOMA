import { PGlite } from '@electric-sql/pglite';
import type { DatabaseService } from '../database.service';
import type { AllocationResult } from '../charges/allocation.service';
import { januaryOpening, openingInstruction } from './january-opening';

const year = new Date().getUTCFullYear() + 1;
const period = year + '-01';
const db = new PGlite();
const runner = db as unknown as DatabaseService;
const input = {
  groupId: 'group',
  userId: 'user',
  intakeId: 'receipt',
  amount: 40.5,
  receivedAt: new Date(`${year}-01-01T03:00:00Z`),
  receiptDate: `${year - 1}-12-31`,
};
const empty: AllocationResult = {
  strategy: 'none',
  allocations: [],
  fullyCoveredChargeIds: [],
  partiallyCoveredChargeId: null,
  leftoverAmount: 40.5,
};
const attempt = () => januaryOpening(runner, input, empty, 'propose');
beforeAll(async () => {
  await db.exec(`
 CREATE TABLE whatsapp_text_messages(phone text,received_at timestamp,text text);
 CREATE TABLE users(id text,telefono text);
 CREATE TABLE savings_groups(id text, cycle_year int);
 CREATE TABLE annual_closeouts(group_id text, year int,status text);
 CREATE TABLE group_members(group_id text,user_id text,status text,family_head_id text);
 CREATE TABLE shadow_voucher_decisions(intake_id text,matched_user_id text,matched_group_id text,phone_match_count int);
 CREATE TABLE whatsapp_receipt_intakes(id text,phone text,caption text,received_at timestamp,chosen_group_id text,group_choice_source text,
    voucher_id text,dismissed_at timestamp,false_positive boolean default false,message_id text);
 CREATE TABLE system_config(key varchar(50) primary key,value jsonb,updated_at timestamp);
 CREATE TABLE charges(id text,period text,type text,part int,amount numeric,user_id text default 'user',group_id text default 'group',
    status text default 'pending',paid_amount numeric,fine_amount numeric,voluntary boolean default false,due_date timestamp);
 INSERT INTO users VALUES ('user','0900000000');
 INSERT INTO savings_groups VALUES ('group',${year});
 INSERT INTO group_members VALUES ('group','user','active',null);
 INSERT INTO shadow_voucher_decisions VALUES ('receipt','user','group',1);
 INSERT INTO whatsapp_receipt_intakes(id,phone,received_at,chosen_group_id,group_choice_source)
 VALUES ('receipt','593900000000','${year}-01-01 03:00','group','open');
 INSERT INTO charges(id,period,type,part,amount,due_date) VALUES
 ('a','${period}','fee',0,20,'${year}-01-16'),('b','${period}','fee',1,20,'${year}-02-16'),
 ('c','${period}','adminFee',0,0.50,'${year}-01-16'),('d','${year}-02','fee',0,20,'${year}-02-16');
 INSERT INTO system_config VALUES ('jan:${year}:group','{"period":"${period}","scope":"exact-opening"}','${year - 1}-12-01');`);
}, 30000);
beforeEach(async () => {
  await db.exec('BEGIN');
});
afterEach(async () => {
  await db.exec('ROLLBACK');
});
afterAll(async () => {
  await db.close();
});

it('incluye las dos partes de enero y gestión, sin incluir febrero', async () => {
  const proposed = await attempt();
  expect(proposed).toMatchObject({
    januaryOpening: 'authorized',
    strategy: 'exact_match',
    leftoverAmount: 0,
    fullyCoveredChargeIds: ['a', 'b', 'c'],
  });
  expect(proposed.allocations.map((c) => c.amount)).toEqual([20, 20, 0.5]);
  expect(await januaryOpening(runner, input, proposed, 'locked')).toEqual(
    proposed,
  );
});
it.each([20, 20.5, 40.49, 40.51, 60.5])(
  'no adelanta una combinación por %s',
  async (amount) => {
    expect(
      await januaryOpening(runner, { ...input, amount }, empty, 'propose'),
    ).toBe(empty);
  },
);
it('sin autorización propone para revisión y respeta la instrucción expresa del socio', async () => {
  await db.exec('DELETE FROM system_config');
  expect(await attempt()).toMatchObject({
    januaryOpening: 'review',
    strategy: 'none',
  });
  expect(
    (await januaryOpening(runner, input, empty, 'preview')).allocations,
  ).toHaveLength(3);
  await db.exec(
    `UPDATE whatsapp_receipt_intakes SET caption='Pago de enero de ${year}'`,
  );
  expect((await attempt()).januaryOpening).toBe('authorized');
});
it.each([
  "UPDATE charges SET paid_amount=5,status='partial' WHERE id='a'",
  "UPDATE charges SET status='paid' WHERE id='c'",
  "INSERT INTO charges(id,period,type,part,amount) VALUES ('x','2000-01','fee',0,3)",
  "UPDATE system_config SET updated_at='2999-01-01'",
  'DELETE FROM system_config',
  "INSERT INTO whatsapp_text_messages SELECT phone,received_at,'para febrero' FROM whatsapp_receipt_intakes",
  `INSERT INTO savings_groups VALUES ('second',${year}); INSERT INTO group_members VALUES ('second','user','active',null);
    INSERT INTO charges(id,period,type,part,amount,due_date,group_id) VALUES ('e','${period}','fee',0,20,'${year}-01-16','second')`,
  "UPDATE whatsapp_receipt_intakes SET caption='para febrero'",
  "UPDATE whatsapp_receipt_intakes SET voucher_id='applied'",
  "UPDATE group_members SET family_head_id='other'",
  "INSERT INTO users VALUES ('other','0900000000');INSERT INTO group_members VALUES ('group','other','active',null)",
  "INSERT INTO users VALUES ('child','0911111111');INSERT INTO group_members VALUES ('group','child','active','user')",
  'UPDATE savings_groups SET cycle_year=cycle_year+1',
  'UPDATE shadow_voucher_decisions SET phone_match_count=2',
])('revalida bajo bloqueo ante %s', async (sql) => {
  const proposed = await attempt();
  await db.exec(sql);
  expect(
    (await januaryOpening(runner, input, proposed, 'locked')).strategy,
  ).toBe('none');
});
it('no interpreta texto contradictorio ni abre el ciclo desde noviembre', async () => {
  expect(openingInstruction('enero 2027 y febrero', 2027, true)).toBe(false);
  expect(
    await januaryOpening(
      runner,
      { ...input, receiptDate: `${year - 1}-11-30` },
      empty,
      'propose',
    ),
  ).toBe(empty);
});
