import sharp from 'sharp';
import { BusinessesService } from '../src/businesses/businesses.service';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('Servicios de SOMA', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const service = new SubscriptionsService({
    getPool: () => pool,
  } as DatabaseService);
  const a = randomUUID(),
    b = randomUUID(),
    g = randomUUID();
  afterAll(async () => {
    await pool.query('DELETE FROM soma_renewals WHERE target=$1', [b]);
    await pool.query(
      'DELETE FROM soma_service_events WHERE target=ANY($1::uuid[])',
      [[a, b, g]],
    );
    await pool.query('DELETE FROM group_members WHERE group_id=$1', [g]);
    await pool.query('DELETE FROM savings_groups WHERE id=$1', [g]);
    await pool.query('DELETE FROM personal_plans WHERE user_id=$1', [a]);
    await pool.query('DELETE FROM personal_obligations WHERE user_id=$1', [a]);
    await pool.query('DELETE FROM personal_categories WHERE user_id=$1', [a]);
    await pool.query('DELETE FROM personal_profiles WHERE user_id=$1', [a]);
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[a, b]]);
    await pool.end();
  });
  it('reserva la gestión para el corte del grupo y evita duplicar suscripciones', async () => {
    for (const id of [a, b])
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Test','Servicios',$2,$3,'!')",
        [
          id,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          id + '@example.invalid',
        ],
      );
    await pool.query(
      'INSERT INTO savings_groups(id,name,slug,cycle_year,modules_config) VALUES ($1,$2,$2,2026,\'{"adminFee":{"enabled":true,"amount":0.85}}\' )',
      [g, g],
    );
    await pool.query(
      'INSERT INTO group_members(group_id,user_id) VALUES ($1,$2),($1,$3)',
      [g, a, b],
    );
    const info = await service.list();
    expect(info.users).toContainEqual(
      expect.objectContaining({
        id: a,
        memberships: [expect.objectContaining({ id: g })],
      }),
    );
    const pay = {
      action: 'payment' as const,
      plan: 'group',
      units: 2,
      cents: 50,
      months: 1,
      revision: 1,
      target: g,
      reference: randomUUID(),
      previous: '0',
      today: info.today,
    };
    expect(
      info.groups.find((row: { id: string }) => row.id === g),
    ).toMatchObject({ amount: '0.85', enabled: true });
    expect(info.plans).not.toContainEqual(
      expect.objectContaining({ code: 'group' }),
    );
    await expect(service.price(pay, 'admin')).rejects.toThrow('cambiaron');
    await expect(service.record('admin', pay)).rejects.toThrow('cambiaron');
    expect(
      (
        await pool.query('SELECT 1 FROM soma_service_events WHERE target=$1', [
          g,
        ])
      ).rows,
    ).toHaveLength(0);
    const personal = {
      ...pay,
      target: a,
      plan: 'personal',
      units: 1,
      cents: 250,
    };
    const attempts = await Promise.allSettled([
      service.record('admin', personal),
      service.record('admin', personal),
    ]);
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const receipt = attempts.find((r) => r.status === 'fulfilled')!.value;
    await expect(
      service.record('admin', { ...personal, target: b }),
    ).rejects.toThrow('comprobante');
    expect(
      (
        await pool.query('SELECT 1 FROM personal_profiles WHERE user_id=$1', [
          b,
        ])
      ).rows,
    ).toHaveLength(0);
    const access = async () =>
      (
        await pool.query<{ state: string; business: string }>(
          "SELECT soma_access($1,'personal') AS state,soma_access($1,'business') AS business",
          [a],
        )
      ).rows[0];
    expect(await access()).toEqual({ state: 'personal', business: 'legacy' });
    expect((await service.mine(a)).access.personal).toBe(true);
    await pool.query(
      `INSERT INTO personal_obligations(user_id,frequency,amount,description,due_on,remind_after,is_active)
    VALUES ($1,'one_time',2,'Hoy',$2,NULL,true),
    ($1,'one_time',2,'Mañana',$2::date+1,NULL,true),
    ($1,'one_time',2,'Pospuesto',$2,now()+interval '1 hour',true),
    ($1,'one_time',2,'Inactivo',$2,NULL,false)`,
      [a, info.today],
    );
    await pool.query(
      `INSERT INTO personal_plans(user_id,kind,amount,planned_on,description)
    VALUES ($1,'income',9,$2,'Hoy'),($1,'expense',4,$2::date+1,'Después')`,
      [a, info.today],
    );
    expect((await service.mine(a)).home).toEqual({
      reminders: 2,
      deliveries: null,
    });
    const pause = await service.record('admin', {
      ...personal,
      action: 'pause',
      previous: receipt.id,
    });
    expect((await access()).state).toBe('off');
    expect((await service.mine(a)).access.personal).toBe(false);
    expect((await service.mine(a)).home.reminders).toBeNull();
    const resume = await service.record('admin', {
      ...personal,
      action: 'resume',
      previous: pause.id,
    });
    expect((await access()).state).toBe('personal');
    await service.record('admin', {
      ...personal,
      previous: resume.id,
      reference: randomUUID(),
    });
    const rows = (await service.list()).events.filter(
      (e) =>
        e.plan === 'personal' &&
        [resume.id, receipt.id, pause.id].includes(e.id),
    );
    expect(rows).toHaveLength(3);
    const shop = new BusinessesService({
      getPool: () => pool,
    } as DatabaseService);
    const flag = process.env.SOMA_LOCAL_CATALOG;
    try {
      process.env.SOMA_LOCAL_CATALOG = '1';
      await shop.create(b, 'Negocio local');
      expect(await service.mine(b)).toMatchObject({
        access: { business: true },
        shopName: 'Negocio local',
      });
      expect(await shop.dashboard(b)).toMatchObject({ localCatalog: true });
      const basic = {
        ...personal,
        target: b,
        plan: 'business',
        cents: 375,
        reference: randomUUID(),
      };
      const initial = await service.record('admin', basic);
      expect(await shop.dashboard(b)).toMatchObject({ localCatalog: false });
      const upgrade = {
        ...basic,
        previous: initial.id,
        plan: 'web',
        cents: 750,
        reference: randomUUID(),
      };
      await expect(service.record('admin', upgrade)).rejects.toThrow(
        'vencimiento',
      );
      await pool.query(
        "UPDATE soma_service_events SET starts='2000-01-01', ends='2000-02-01' WHERE target=$1",
        [b],
      );
      expect(
        (
          await pool.query<{ access: string }>(
            "SELECT soma_access($1,'business') AS access",
            [b],
          )
        ).rows[0].access,
      ).toBe('off');
      const web = await service.record('admin', upgrade);
      const proof = (
        await sharp({
          create: { width: 10, height: 10, channels: 3, background: 'white' },
        })
          .jpeg()
          .toBuffer()
      ).toString('base64');
      const request = {
        plan: 'web',
        previous: web.id,
        revision: 1,
        months: 1,
        cents: 750,
        reference: randomUUID(),
        proof,
      };
      const pending = async () =>
        (
          await pool.query<{ id: string }>(
            'SELECT id FROM soma_renewals WHERE target=$1 AND reviewed IS NULL',
            [b],
          )
        ).rows[0].id;
      await expect(service.submit(b, request)).rejects.toThrow();
      await pool.query(
        'UPDATE soma_service_events SET starts=$2::date-30,ends=$2::date,grace=3 WHERE id=$1',
        [web.id, info.today],
      );
      await expect(service.submit(a, request)).rejects.toThrow();
      expect(await service.mine(b)).toMatchObject({
        access: { business: true },
        plans: [{ days: 0, pending: false }],
      });
      expect(await shop.dashboard(b)).toMatchObject({ localCatalog: true });
      await service.submit(b, request);
      await expect(service.submit(b, request)).rejects.toThrow();
      expect(await service.mine(b)).toMatchObject({
        plans: [{ pending: true }],
      });
      const first = await pending();
      await service.review('admin', {
        id: first,
        decision: 'reject',
        reason: 'Falta el importe',
      });
      expect(await service.mine(b)).toMatchObject({
        plans: [{ pending: false, reason: 'Falta el importe' }],
      });
      await pool.query(
        'UPDATE soma_service_events SET ends=$2::date-3 WHERE id=$1',
        [web.id, info.today],
      );
      expect(await shop.dashboard(b)).toMatchObject({ localCatalog: false });
      expect(await service.mine(b)).toMatchObject({
        access: { business: false },
        shopName: null,
      });
      await service.submit(b, request);
      const approval = {
        id: await pending(),
        decision: 'approve' as const,
        reason: '',
      };
      expect((await service.proof(approval.id)).photo).toBeTruthy();
      const reviews = await Promise.allSettled([
        service.review('admin', approval),
        service.review('admin', approval),
      ]);
      expect(reviews.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await service.mine(b)).toMatchObject({
        plans: [{ renewed: true, enrolled: false, pending: false }],
      });
      expect(
        (
          await pool.query(
            'SELECT id FROM soma_service_events WHERE reference=$1',
            [request.reference],
          )
        ).rows,
      ).toHaveLength(1);
      await expect(service.proof(approval.id)).rejects.toThrow();

      expect(await shop.dashboard(b)).toMatchObject({ localCatalog: true });
    } finally {
      if (flag === undefined) delete process.env.SOMA_LOCAL_CATALOG;
      else process.env.SOMA_LOCAL_CATALOG = flag;
    }
    const periods = await pool.query<{ starts: Date; ends: Date }>(
      "SELECT starts,ends FROM soma_service_events WHERE target=$1 AND action='payment' ORDER BY id",
      [a],
    );
    expect(periods.rows[1].starts).toEqual(periods.rows[0].ends);
    const offer = {
      ...personal,
      target: b,
      plan: 'business',
      cents: 375,
      discount: 75,
      reason: 'Prueba',
      reference: randomUUID(),
      previous: '0',
    };
    const latest = await pool.query<{ id: string }>(
      'SELECT id FROM soma_service_events WHERE target=$1 ORDER BY id DESC LIMIT 1',
      [b],
    );
    offer.plan = 'web';
    offer.cents = 750;
    offer.previous = latest.rows[0].id;
    await expect(
      service.record('admin', { ...offer, reason: '' }),
    ).rejects.toThrow();
    await expect(
      service.record('admin', { ...offer, discount: 750 }),
    ).rejects.toThrow();
    const net = await service.record('admin', offer);
    const free = {
      ...offer,
      previous: net.id,
      action: 'courtesy' as const,
      discount: 750,
      reference: '',
    };
    const gift = await service.record('admin', free);
    await expect(service.record('admin', free)).rejects.toThrow();
    const benefits = await pool.query(
      'SELECT cents,discount,actor,action,reference FROM soma_service_events WHERE id=ANY($1::bigint[]) ORDER BY id',
      [[net.id, gift.id]],
    );
    expect(benefits.rows).toEqual([
      {
        cents: 675,
        discount: 75,
        actor: 'admin',
        action: 'payment',
        reference: offer.reference,
      },
      {
        cents: 0,
        discount: 750,
        actor: 'admin',
        action: 'courtesy',
        reference: null,
      },
    ]);
  });
  it('contrata desde cero, permite corregir y activa un solo plan al aprobar', async () => {
    const user = randomUUID();
    const initial = await service.list();
    const settings = initial.settings;
    const proof = (
      await sharp({
        create: { width: 10, height: 10, channels: 3, background: 'white' },
      })
        .jpeg()
        .toBuffer()
    ).toString('base64');
    const request = {
      previous: '0',
      plan: 'web',
      months: 1,
      cents: 750,
      revision: 1,
      proof,
      reference: randomUUID(),
      instructionRevision: settings.revision + 1,
    };
    await pool.query(
      "INSERT INTO users(id,first_name,second_name,cedula,email,password,is_active) VALUES ($1,'Test','Alta',$2,$3,'!',true)",
      [
        user,
        String(Math.floor(Math.random() * 9e9) + 1e9),
        user + '@example.invalid',
      ],
    );
    try {
      expect((await service.mine(user)).offers).toHaveLength(3);
      expect((await service.mine(user)).access).toEqual({
        personal: false,
        business: false,
      });
      await expect(service.submit(user, request)).rejects.toThrow(
        'instrucciones',
      );
      await service.updateInstructions('admin', {
        instructions: 'Transferencia de prueba',
        revision: settings.revision,
      });
      await expect(
        service.updateInstructions('admin', settings),
      ).rejects.toThrow();
      await expect(
        service.submit(user, { ...request, cents: 1 }),
      ).rejects.toThrow();
      await service.submit(user, request);
      const pending = async () =>
        (
          await pool.query<{ id: string }>(
            'SELECT id FROM soma_renewals WHERE target=$1 AND reviewed IS NULL',
            [user],
          )
        ).rows[0].id;
      expect(await service.mine(user)).toMatchObject({
        plans: [],
        offers: [{ plan: 'personal' }, { plan: 'web', pending: true }],
      });
      await expect(
        service.submit(user, {
          ...request,
          plan: 'business',
          cents: 375,
          reference: randomUUID(),
        }),
      ).rejects.toThrow();
      await expect(
        service.submit(user, { ...request, plan: 'personal', cents: 250 }),
      ).rejects.toThrow();
      await service.review('admin', {
        id: await pending(),
        decision: 'reject',
        reason: 'Foto borrosa',
      });
      expect((await service.mine(user)).offers).toContainEqual(
        expect.objectContaining({ plan: 'web', reason: 'Foto borrosa' }),
      );
      const promo = {
        plan: 'web',
        months: 1,
        cents: 750,
        revision: 1,
        promo: 125,
        promoDays: 7,
      };
      await expect(
        service.price({ ...promo, promo: 750 }, user),
      ).rejects.toThrow();
      await expect(
        service.price({ ...promo, today: '2000-01-01' }, user),
      ).rejects.toThrow();
      await service.price(promo, user);
      expect((await service.mine(user)).offers).toContainEqual(
        expect.objectContaining({ plan: 'web', cents: 625, promo: 125 }),
      );
      await pool.query(
        "UPDATE soma_plans SET promo_end=(now() AT TIME ZONE 'America/Guayaquil')::date-1 WHERE code='web' AND revision=2",
      );
      expect((await service.mine(user)).offers).toContainEqual(
        expect.objectContaining({ plan: 'web', cents: 750, promo: 0 }),
      );
      await expect(
        service.submit(user, { ...request, revision: 2, cents: 625 }),
      ).rejects.toThrow();
      await pool.query(
        "UPDATE soma_plans SET promo_end=(now() AT TIME ZONE 'America/Guayaquil')::date WHERE code='web' AND revision=2",
      );
      await expect(
        service.submit(user, { ...request, revision: 2 }),
      ).rejects.toThrow();
      await service.submit(user, { ...request, revision: 2, cents: 625 });
      await service.price(
        { ...promo, revision: 2, promo: 0, promoDays: 0 },
        user,
      );
      expect((await service.mine(user)).offers).toContainEqual(
        expect.objectContaining({ plan: 'web', pending: true, cents: 625 }),
      );
      const approval = {
        id: await pending(),
        decision: 'approve' as const,
        reason: '',
      };
      const attempts = await Promise.allSettled([
        service.review('admin', approval),
        service.review('admin', approval),
      ]);
      expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await service.mine(user)).toMatchObject({
        access: { personal: false, business: true },
        plans: [{ plan: 'web', renewed: true, enrolled: true }],
        offers: [{ plan: 'personal' }],
      });
      await expect(
        service.submit(user, { ...request, reference: randomUUID() }),
      ).rejects.toThrow();
      expect(
        (
          await pool.query(
            'SELECT cents,discount FROM soma_service_events WHERE target=$1',
            [user],
          )
        ).rows,
      ).toEqual([{ cents: 625, discount: 125 }]);
      const trial = {
        plan: 'personal',
        revision: 1,
        months: 1,
        cents: 250,
        action: 'courtesy' as const,
        reference: '',
        units: 1,
        previous: '0',
        target: user,
        today: (await service.list()).today,
        trial: 14,
        discount: 250,
        reason: 'Prueba',
      };
      const entry = await service.record('admin', trial);
      expect((await service.mine(user)).plans).toContainEqual(
        expect.objectContaining({
          plan: 'personal',
          days: 14,
          cents: 250,
          trial: 14,
        }),
      );
      await expect(
        service.record('admin', { ...trial, previous: entry.id }),
      ).rejects.toThrow();
      const regular = {
        plan: trial.plan,
        target: user,
        units: 1,
        today: trial.today,
        months: 1,
        revision: 1,
        cents: 250,
        reference: '',
      };
      const pause = await service.record('admin', {
        ...regular,
        previous: entry.id,
        action: 'pause',
      });
      const resume = await service.record('admin', {
        ...regular,
        previous: pause.id,
        action: 'resume',
      });
      expect((await service.mine(user)).plans).toContainEqual(
        expect.objectContaining({ trial: 14, days: 14 }),
      );
      await service.record('admin', {
        ...regular,
        previous: resume.id,
        action: 'payment',
        reference: randomUUID(),
      });
      const paidPlans = (await service.mine(user)).plans;
      expect(
        paidPlans.find((p) => p.plan === 'personal')?.days,
      ).toBeGreaterThanOrEqual(42);
      expect(paidPlans).toContainEqual(
        expect.objectContaining({
          trial: null,
          plan: 'personal',
        }),
      );
    } finally {
      await pool.query(
        `WITH removed AS (DELETE FROM soma_plan_changes WHERE plan='web' AND actor=$1 RETURNING revision)
        UPDATE soma_plans SET promo=0,promo_end=NULL,revision=1 WHERE code='web' AND revision IN (SELECT revision FROM removed)`,
        [user],
      );
      await pool.query('DELETE FROM personal_categories WHERE user_id=$1', [
        user,
      ]);
      await pool.query('DELETE FROM personal_profiles WHERE user_id=$1', [
        user,
      ]);
      await pool.query('DELETE FROM soma_renewals WHERE target=$1', [user]);
      await pool.query('DELETE FROM soma_service_events WHERE target=$1', [
        user,
      ]);
      await pool.query('DELETE FROM users WHERE id=$1', [user]);
      await pool.query(
        'UPDATE soma_payment_instructions SET instructions=$1,revision=$2 WHERE revision=$2::int+1',
        [settings.instructions, settings.revision],
      );
    }
  });
  it('audita una tarifa y rechaza cambios con revisión antigua', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const local = new SubscriptionsService({
        getPool: () => client,
      } as unknown as DatabaseService);
      const change = {
        plan: 'personal',
        months: 3,
        cents: 600,
        grace: 2,
        reminder: 10,
        revision: 1,
      };
      await local.price(change, 'owner');
      await expect(local.price(change, 'other')).rejects.toThrow();
      const log = await client.query(
        "SELECT actor,before_terms,after_terms FROM soma_plan_changes WHERE plan='personal' AND revision=2",
      );
      expect(log.rows).toMatchObject([
        {
          actor: 'owner',
          before_terms: { cents: 250 },
          after_terms: { months: 3, cents: 600, grace: 2, reminder: 10 },
        },
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});
