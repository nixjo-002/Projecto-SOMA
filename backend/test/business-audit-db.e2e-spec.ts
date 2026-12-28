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
describeDb('Mi negocio de la primera compra al cierre', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const shop = new BusinessesService(db);
  const orders = new OrdersService(db);
  const stock = new InventoryService(db);
  let owner: string;
  beforeEach(() => {
    owner = randomUUID();
  });
  afterAll(async () => {
    await pool.end();
  });
  afterEach(async () => {
    await pool.query('DELETE FROM users WHERE id=$1 AND email=$2', [
      owner,
      owner + '@example.invalid',
    ]);
  });
  it.each(['delivered', 'cancelled'] as const)(
    'concilia cotización, lote, cobros y cierre con estado %s',
    async (status) => {
      const delivered = status === 'delivered';
      const email = owner + '@example.invalid';
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Taller','Demo',$2,$3,'!')",
        [owner, String(Math.floor(Math.random() * 9e9) + 1e9), email],
      );
      expect(await shop.dashboard(owner)).toEqual({ shop: null });
      const { id } = await shop.create(owner, 'Panadería');
      const { id: offer } = await shop.offer(owner, {
        name: 'Harina',
        supplier: 'Molino',
        unit: 'g',
        size: 1000,
        cents: 300,
      });
      const { id: recipe } = await shop.recipe(owner, {
        name: 'Masa',
        portions: 10,
        active: 20,
        waiting: 10,
        hourly: 600,
        extras: 0,
        steps: '',
        ingredients: [{ offer, quantity: 500 }],
      });
      const { id: product } = await shop.product(owner, {
        name: 'Pan',
        recipe,
        portions: 1,
        price: 150,
        packaging: 10,
      });
      const plan = await shop.quote(owner, {
        product,
        quantity: 10,
        price: 150,
        goal: 30,
        offers: [offer],
        save: true,
      });
      expect(plan).toMatchObject({ cost: 450, sale: 1500 });
      if (!('id' in plan) || typeof plan.id !== 'string')
        throw new Error('Falta la cotización');
      const quote = plan.id;
      const { id: customer } = await orders.customer(owner, {
        name: 'Sol',
        phone: '',
      });
      await orders.order(owner, {
        quote,
        customer,
        delivery: '2090-01-10T12:00',
        buffer: 30,
        notes: '',
      });
      const entry = { quote, sequence: 1, cents: 500, method: 'cash' as const };
      await orders.collection(owner, entry);
      expect((await orders.collection(owner, entry)).repeated).toBe(true);
      await stock.purchase(owner, { version: 0, offer, packs: 1, cents: 400 });
      await stock.start(owner, {
        quote,
        version: 1,
        reuse: [],
        uses: [{ recipe, offer, amount: 50000 }],
      });
      const finish = {
        version: 2,
        quote,
        packaging: 100,
        confirm: true,
        yields: [{ recipe, produced: 10, keep: 0, active: 20, extras: 0 }],
      };
      expect((await stock.finish(owner, finish)).total).toBe(500);
      expect((await inventory(db, id)).lots).toMatchObject([
        { remaining: 50000, value: 200 },
      ]);
      await expect(
        orders.collection(owner, {
          ...entry,
          sequence: 2,
          cents: -100,
          commercial: true,
        }),
      ).rejects.toThrow('entregada');
      await expect(
        orders.status(owner, {
          quote,
          status: 'cancelled',
          previousStatus: 'confirmed',
        }),
      ).rejects.toThrow('cambió');
      const second = delivered ? 1000 : -500;
      if (!delivered) {
        await expect(orders.status(owner, { quote, status })).rejects.toThrow(
          'devolución',
        );
        await orders.collection(owner, {
          ...entry,
          sequence: 2,
          cents: second,
        });
      }
      await orders.status(owner, { quote, status });
      if (delivered)
        await orders.collection(owner, {
          ...entry,
          sequence: 2,
          cents: second,
        });
      await shop.cash(owner, {
        sequence: 1,
        kind: 'expense',
        label: 'Luz',
        cents: 100,
      });
      // Simular el paso de mes solo para el negocio recién creado.
      for (const [table, column] of [
        ['business_orders', 'completed_at'],
        ['business_collections', 'created_at'],
        ['business_stock_events', 'created_at'],
        ['business_cash', 'day'],
      ]) {
        await pool.query(
          `UPDATE ${table} SET ${column}='2020-01-15' WHERE business_id=$1`,
          [id],
        );
      }
      await shop.cash(owner, {
        sequence: 2,
        kind: 'close',
        label: '2020-01',
        cents: 0,
      });
      const dashboard = await shop.dashboard(owner);
      if (!dashboard.shop) throw new Error('Falta el negocio');
      expect(dashboard.orders).toMatchObject([
        { status, entries: [{ cents: 500 }, { cents: second }] },
      ]);
      expect(dashboard.quotes?.[0].snapshot).toMatchObject({ cost: 450 });
      expect(dashboard.cash).toMatchObject({
        balance: delivered ? 1000 : -500,
        entries: [
          { kind: 'expense' },
          {
            kind: 'close',
            snapshot: {
              opening: 0,
              incoming: delivered ? 1500 : 500,
              outgoing: delivered ? 500 : 1000,
              closing: delivered ? 1000 : -500,
              measured: delivered ? 1500 : 0,
              missing: 0,
              expenses: 100,
              profit: delivered ? 900 : -600,
            },
          },
        ],
      });
      if (delivered) {
        const refund = {
          ...entry,
          sequence: 3,
          cents: -1500,
          commercial: true,
        };
        const result = await Promise.all([
          orders.collection(owner, refund),
          orders.collection(owner, refund),
        ]);
        expect(result.filter((x) => x.repeated)).toHaveLength(1);
        await expect(
          orders.collection(owner, { ...refund, commercial: false }),
        ).rejects.toThrow();
        await expect(
          orders.collection(owner, { ...entry, sequence: 4, cents: 1 }),
        ).rejects.toThrow();
        const updated = await shop.dashboard(owner);
        if (!updated.shop) throw Error('Falta el negocio');
        expect(updated.orders[0].sale).toBe(0);
        expect(updated.cash.balance).toBe(-500);
        expect(updated.cash.entries[1].snapshot).toMatchObject({
          profit: 900,
          closing: 1000,
        });
        expect(
          await shop.insights(owner, updated.cash.today.slice(0, 7)),
        ).toMatchObject({ commercial: 1500, refunds: 1500 });
      }
    },
  );
});
