import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';
import {
  InventoryService,
  inventory,
} from '../src/businesses/inventory.service';
import { OrdersService } from '../src/businesses/orders.service';
const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb('Inventario y producción con PostgreSQL', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const shop = new BusinessesService(db);
  const orders = new OrdersService(db);
  const stock = new InventoryService(db);
  const owners = [randomUUID(), randomUUID()];
  const [a, b] = owners;
  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
    await pool.end();
  });
  it('protege compras y consumos concurrentes y conserva la cotización al reutilizar sobrantes', async () => {
    for (const id of owners) {
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Taller','Demo',$2,$3,'!')",
        [
          id,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          id + '@example.invalid',
        ],
      );
      await shop.create(id, 'Taller');
    }
    const { id } = await shop.summary(a);
    const customer = await orders.customer(a, { name: 'Sol', phone: '' });
    const offer = await shop.offer(a, {
      name: 'Harina',
      supplier: 'Trigal',
      unit: 'g',
      size: 500,
      cents: 300,
    });
    const recipe = await shop.recipe(a, {
      name: 'Masa',
      portions: 4,
      hourly: 0,
      active: 5,
      waiting: 0,
      steps: '',
      extras: 0,
      ingredients: [{ offer: offer.id, quantity: 500 }],
    });
    const product = await shop.product(a, {
      name: 'Pan',
      recipe: recipe.id,
      portions: 1,
      price: 200,
      packaging: 0,
    });
    async function reserve(n: number, hour: string) {
      await shop.quote(a, {
        product: product.id,
        price: 200,
        goal: 30,
        quantity: n,
        offers: [offer.id],
        save: true,
      });
      const {
        rows: [row],
      } = await pool.query<{ id: string }>(
        "SELECT id FROM business_quotes WHERE business_id=$1 AND snapshot->>'quantity'=$2",
        [id, String(n)],
      );
      await orders.order(a, {
        quote: row.id,
        customer: customer.id,
        delivery: '2090-01-01T' + hour,
        buffer: 0,
        notes: '',
      });
      return row.id;
    }
    const quote = await reserve(3, '10:00');
    const second = await reserve(1, '11:00');
    const purchase = { version: 0, offer: offer.id, packs: 1, cents: 400 };
    await expect(stock.purchase(b, purchase)).rejects.toThrow('Oferta');
    const race = await Promise.allSettled([
      stock.purchase(a, purchase),
      stock.purchase(a, purchase),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const start = {
      version: 1,
      quote,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
    };
    await expect(
      orders.status(a, { quote, status: 'preparing' }),
    ).rejects.toThrow('inventario');
    await expect(
      stock.start(a, { ...start, uses: [{ ...start.uses[0], amount: 50001 }] }),
    ).rejects.toThrow('existencias');
    expect((await inventory(db, id)).lots[0].remaining).toBe(50000);
    const runs = await Promise.allSettled([
      stock.start(a, start),
      stock.start(a, start),
    ]);
    expect(runs.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await inventory(db, id)).lots).toHaveLength(0);
    await expect(
      orders.status(a, { quote, status: 'ready' }),
    ).rejects.toThrow();
    const finish = {
      version: 2,
      quote,
      confirm: true,
      packaging: 0,
      yields: [
        { recipe: recipe.id, active: 5, extras: 0, produced: 4, keep: 1 },
      ],
    };
    expect((await stock.finish(a, { ...finish, confirm: false })).total).toBe(
      300,
    );
    expect((await inventory(db, id)).lots).toHaveLength(0);
    await stock.finish(a, finish);
    await expect(stock.finish(a, finish)).rejects.toThrow('cambió');
    const [lot] = (await inventory(db, id)).lots;
    expect(lot).toMatchObject({ recipe: recipe.id, remaining: 1, value: 100 });
    await expect(
      stock.discard(b, {
        lot: lot.id,
        amount: 1,
        reason: 'Prueba',
        version: 0,
      }),
    ).rejects.toThrow('Lote');
    await stock.start(a, {
      version: 3,
      quote: second,
      reuse: [lot.id],
      uses: [],
    });
    const result = await stock.finish(a, {
      ...finish,
      version: 4,
      quote: second,
      yields: [
        { recipe: recipe.id, active: 0, extras: 0, produced: 0, keep: 0 },
      ],
    });
    expect(result).toMatchObject({
      total: 100,
      reused: 100,
      materials: 0,
      variance: -200,
    });
    expect((await inventory(db, id)).lots).toHaveLength(0);
    expect(
      (
        await pool.query(
          "SELECT snapshot->'cost' AS cost FROM business_quotes WHERE business_id=$1 AND id=$2",
          [id, second],
        )
      ).rows[0],
    ).toEqual({ cost: 300 });
    await stock.purchase(a, { ...purchase, version: 5 });
    const [raw] = (await inventory(db, id)).lots;
    await stock.discard(a, {
      version: 6,
      lot: raw.id,
      amount: 12500,
      reason: 'Daño',
    });
    expect((await inventory(db, id)).lots[0]).toMatchObject({
      remaining: 37500,
      value: 300,
    });
  });
});
