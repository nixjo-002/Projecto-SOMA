import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { businessContext } from '../src/businesses/business-context';
import { BusinessesService } from '../src/businesses/businesses.service';
import { lockBusiness } from '../src/businesses/lock-business';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('Contexto de negocio con PostgreSQL', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const businesses = new BusinessesService(db);
  const subscriptions = new SubscriptionsService(db);
  const users = Array.from({ length: 5 }, () => randomUUID());
  const [first, second, empty, race, legacy] = users;
  beforeAll(async () => {
    for (const user of users) {
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES($1,'Tienda','Local',$2,$3,'!')",
        [
          user,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          user + '@example.invalid',
        ],
      );
    }
    await businesses.create(first, 'Primera', 'preparations');
    await businesses.create(second, 'Segunda');
  });
  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users]);
    await pool.end();
  });

  it('separa las preparaciones de la reventa por negocio', async () => {
    expect(await businesses.dashboard(first)).toMatchObject({
      activity: 'preparations',
    });
    expect(await businesses.dashboard(second)).toMatchObject({
      activity: null,
    });
    const eggs = await businesses.offer(first, {
      name: 'Huevos',
      supplier: 'Granja',
      unit: 'u',
      size: 12,
      cents: 240,
    });
    const item = { name: 'Caja', portions: 1, price: 500, packaging: 20 };
    await expect(businesses.product(first, item)).rejects.toThrow('receta');
    await expect(
      businesses.product(first, { ...item, stockOffer: eggs.id }),
    ).rejects.toThrow('receta');
    const cake = await businesses.recipe(first, {
      name: 'Bizcocho',
      ingredients: [{ offer: eggs.id, quantity: 3 }],
      portions: 6,
      active: 20,
      waiting: 35,
      hourly: 400,
      extras: 0,
      steps: '',
    });
    await businesses.product(first, { ...item, recipe: cake.id });
    await expect(
      businesses.product(second, { ...item, recipe: cake.id }),
    ).rejects.toThrow();
    await businesses.product(second, item);
    expect(await businesses.dashboard(first)).toMatchObject({
      products: [{ recipe: cake.id }],
    });
    expect(await businesses.dashboard(second)).toMatchObject({
      products: [{ recipe: null }],
    });
  });

  it('resuelve al titular en la lectura, la reserva y el resumen de la APK sin cambiar el contrato', async () => {
    for (const [user, name] of [
      [first, 'Primera'],
      [second, 'Segunda'],
    ]) {
      const context = await businessContext(pool, user);
      expect(context).toMatchObject({ userId: user, role: 'owner', name });
      const shop = { id: context?.id, name };
      expect(await businesses.summary(user)).toEqual(shop);
      expect((await businesses.dashboard(user)).shop).toEqual(shop);
      expect(await lockBusiness(db, user, (_, id) => Promise.resolve(id))).toBe(
        shop.id,
      );
      expect(await subscriptions.mine(user)).toMatchObject({
        access: { business: true },
        shopName: name,
      });
    }
  });
  it('conserva el alta inicial y no abre operaciones sin tienda', async () => {
    expect(await businessContext(pool, empty)).toBeNull();
    expect(await businesses.dashboard(empty)).toEqual({ shop: null });
    await expect(
      lockBusiness(db, empty, () => Promise.resolve()),
    ).rejects.toThrow('Negocio no disponible');
    expect(await subscriptions.mine(empty)).toMatchObject({
      access: { business: false },
      shopName: null,
    });
  });
  it('dos altas simultáneas dejan una sola membresía', async () => {
    const results = await Promise.allSettled([
      businesses.create(race, 'Uno'),
      businesses.create(race, 'Dos'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const { rows } = await pool.query(
      'SELECT business_id,role FROM business_memberships WHERE user_id=$1',
      [race],
    );
    expect(rows).toEqual([
      { business_id: (await businesses.summary(race))?.id, role: 'owner' },
    ]);
  });
  it('admite altas del servidor anterior y revierte la pertenencia junto a la tienda', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        "INSERT INTO businesses(owner_id,name) VALUES($1,'Anterior')",
        [legacy],
      );
      const result = await client.query(
        'SELECT 1 FROM business_memberships WHERE user_id=$1',
        [legacy],
      );
      expect(result.rowCount).toBe(1);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
    expect(await businesses.summary(legacy)).toBeNull();
    expect(
      (
        await pool.query(
          'SELECT 1 FROM business_memberships WHERE user_id=$1',
          [legacy],
        )
      ).rowCount,
    ).toBe(0);
  });
  it('preserva la membresía obligatoria y los costos independientes de cada tienda', async () => {
    await expect(
      pool.query('DELETE FROM business_memberships WHERE user_id=$1', [first]),
    ).rejects.toMatchObject({ code: '23503' });
    await businesses.saveDefaults(first, {
      revision: 0,
      values: { rate: '4,50' },
    });
    expect(await businesses.dashboard(first)).toMatchObject({
      costDefaults: { revision: 1 },
    });
    expect(await businesses.dashboard(second)).toMatchObject({
      costDefaults: { revision: 0 },
    });
  });
});
