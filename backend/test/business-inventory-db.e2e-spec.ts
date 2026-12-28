import { SalesService } from '../src/businesses/sales.service';
import type { CatalogService } from '../src/businesses/catalog.service';
import sharp from 'sharp';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';
import { cashBook } from '../src/businesses/cash';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';
import {
  InventoryService,
  inventory,
} from '../src/businesses/inventory.service';
import { OrdersController } from '../src/businesses/orders.controller';
import { OrdersService, agenda } from '../src/businesses/orders.service';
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
  async function bakery(
    a: string,
    b: string,
    size: number,
    cents: number,
    quantity: number,
    preparations = false,
  ) {
    for (const id of [a, b]) {
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Taller','Demo',$2,$3,'!')",
        [
          id,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          id + '@example.invalid',
        ],
      );
      await shop.create(
        id,
        'Taller',
        preparations ? 'preparations' : undefined,
      );
    }
    const { id } = (await shop.summary(a))!;
    const customer = await orders.customer(a, { name: 'Sol', phone: '' });
    const offer = await shop.offer(a, {
      name: 'Harina',
      supplier: 'Trigal',
      unit: 'g',
      size,
      cents,
    });
    const recipe = await shop.recipe(a, {
      name: 'Masa',
      portions: 4,
      hourly: 0,
      active: 5,
      waiting: 0,
      steps: '',
      extras: 0,
      ingredients: [{ offer: offer.id, quantity }],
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

    return { id, recipe, offer, product, reserve };
  }
  const probe = async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    return { owner, ...(await bakery(owner, other, 1000, 300, 500, true)) };
  };
  it('guarda el precio una sola vez al reservar y lo revierte si falla la entrega', async () => {
    const { owner, id, offer, product, reserve } = await probe();
    const controller = new OrdersController(orders, shop);
    const user = { sub: owner } as Parameters<OrdersController['order']>[0];
    await reserve(1, '12:00');
    const input = {
      quote: randomUUID(),
      customer: 'new',
      newCustomer: { name: 'Luz', phone: '' },
      delivery: '2090-01-01T12:00',
      buffer: 0,
      notes: '',
      newQuote: {
        product: product.id,
        quantity: 1,
        price: 200,
        goal: 30,
        offers: [offer.id],
        save: true,
      },
    };
    const saved = () =>
      pool.query(
        'SELECT id FROM business_quotes WHERE business_id=$1 AND id=$2',
        [id, input.quote],
      );
    await expect(controller.order(user, input)).rejects.toThrow('producción');
    expect((await saved()).rowCount).toBe(0);
    input.delivery = '2090-01-01T13:00';
    await controller.order(user, input);
    await expect(controller.order(user, input)).rejects.toThrow('ya tiene');
    expect((await saved()).rowCount).toBe(1);
  });
  it('retoma el mismo pedido tras actualizar el costo sin duplicar cliente ni reserva', async () => {
    const { owner, id, offer, product } = await probe();
    const controller = new OrdersController(orders, shop);
    const user = { sub: owner } as Parameters<OrdersController['order']>[0];
    const request = {
      product: product.id,
      quantity: 1,
      price: 200,
      goal: 30,
      offers: [offer.id],
      replacement: true,
      save: false,
    };
    const preview = await shop.quote(owner, request);
    const input = {
      quote: randomUUID(),
      customer: 'new',
      newCustomer: { name: 'Luz', phone: '' },
      delivery: '2090-01-01T12:00',
      buffer: 0,
      notes: 'Sin azúcar',
      newQuote: { ...request, save: true, expectedCost: preview.cost },
    };
    await stock.purchase(owner, {
      version: 0,
      offer: offer.id,
      packs: 1,
      cents: 600,
    });
    await expect(controller.order(user, input)).rejects.toMatchObject({
      status: 409,
      response: { code: 'QUOTE_COST_CHANGED' },
    });
    const updated = await shop.quote(owner, request);
    expect(updated.cost).not.toBe(preview.cost);
    expect(updated.sale).toBe(preview.sale);
    const count = async () =>
      (
        await pool.query(
          `SELECT (SELECT COUNT(*)::int FROM business_orders WHERE business_id=$1) AS orders,
              (SELECT COUNT(*)::int FROM business_quotes WHERE business_id=$1) AS quotes,
              (SELECT COUNT(*)::int FROM business_customers WHERE business_id=$1 AND name='Luz') AS customers`,
          [id],
        )
      ).rows[0] as { orders: number; quotes: number; customers: number };
    expect(await count()).toEqual({ orders: 0, quotes: 0, customers: 0 });
    input.newQuote.expectedCost = updated.cost;
    await controller.order(user, input);
    expect(await count()).toEqual({ orders: 1, quotes: 1, customers: 1 });
    expect(
      (
        await pool.query(
          'SELECT notes FROM business_orders WHERE business_id=$1 AND quote=$2',
          [id, input.quote],
        )
      ).rows,
    ).toEqual([{ notes: input.notes }]);
  });
  it('compra del mes pasado', async () => {
    const { id, owner, offer } = await probe();
    await stock.purchase(owner, {
      version: 0,
      offer: offer.id,
      packs: 2,
      cents: 600,
      paid: 200,
      purchased: '2025-01-31',
      due: '2025-02-10',
    });
    const book = await cashBook(pool, id);
    expect(book.bills[0].day).toBe('2025-01-31');
    expect((await inventory(db, id)).recentPurchases).toEqual([
      {
        offer: offer.id,
        packs: 2,
        cents: 600,
        day: '2025-01-31',
        size: 1000,
        unit: 'g',
      },
    ]);
  });
  it('vendo una vela, apago el alta y corrijo su precio', async () => {
    const { owner } = await probe();
    await shop.options(owner, {
      version: 0,
      inventoryMode: 'off',
      manualProducts: true,
    });
    const p = { name: 'Vela', portions: 1, packaging: 0, price: 100 };
    const { id } = await shop.product(owner, p);
    await stock.counterSale(owner, {
      product: id,
      version: 1,
      quantity: 1,
      price: 100,
      method: 'cash',
      source: 'external',
      unitCost: 35,
      expectedCost: 35,
      confirm: true,
    });
    await shop.options(owner, {
      version: 2,
      inventoryMode: 'off',
      manualProducts: false,
    });
    await shop.product(owner, { ...p, previous: id, price: 125 });
  });
  it('pedido de una porción sin inventario', async () => {
    const { owner, id, recipe, reserve } = await probe();
    const quote = await reserve(1, '12:00');
    await shop.options(owner, {
      version: 0,
      inventoryMode: 'off',
      manualProducts: false,
    });
    await stock.start(owner, { version: 1, quote, reuse: [], uses: [] });
    await stock.finish(owner, {
      version: 2,
      quote,
      confirm: true,
      yields: [
        { recipe: recipe.id, produced: 4, active: 5, extras: 0, keep: 0 },
      ],
      packaging: 0,
    });
    await orders.status(owner, { quote, status: 'delivered' });
    const month = (await cashBook(pool, id)).today.slice(0, 7);
    const report = await shop.insights(owner, month);
    expect(report.waste).toHaveLength(0);
  });
  it('inicio y cancelo antes de usar nada', async () => {
    const { id, owner, reserve } = await probe();
    const quote = await reserve(4, '13:00');
    await stock.start(owner, {
      version: 0,
      quote,
      reuse: [],
      uses: [],
      withoutStock: true,
    });
    await orders.status(owner, { quote, status: 'cancelled', usedPercent: 0 });
    const month = (await cashBook(pool, id)).today.slice(0, 7);
    const report = await shop.insights(owner, month);
    expect(report.cancelledCost).toBe(0);
  });
  it('compra a precio nuevo sin inventario y dos formas de venta', async () => {
    const { owner, reserve, recipe, product, offer } = await probe();
    await shop.options(owner, {
      version: 0,
      inventoryMode: 'off',
      manualProducts: false,
    });
    await stock.purchase(owner, {
      version: 1,
      offer: offer.id,
      packs: 1,
      cents: 600,
    });
    const quote = await reserve(1, '12:00');
    await stock.start(owner, { version: 2, quote, reuse: [], uses: [] });
    const finish = await stock.finish(owner, {
      version: 3,
      quote,
      confirm: true,
      yields: [
        { recipe: recipe.id, produced: 4, active: 5, extras: 0, keep: 0 },
      ],
      packaging: 0,
    });
    const dashboard = await shop.dashboard(owner);
    expect(dashboard).toMatchObject({
      stock: { recentPurchases: [{ offer: offer.id, packs: 1, cents: 600 }] },
      priceReview: [{ id: product.id, original: 150, cost: 300 }],
    });
    expect(finish.total).toBe(300);
  });
  it('configuración y pedido concurrentes', async () => {
    const { id, owner, reserve } = await probe();
    const quote = await reserve(4, '13:00');
    const actions = await Promise.allSettled([
      shop.options(owner, {
        version: 0,
        inventoryMode: 'strict',
        manualProducts: false,
      }),
      stock.start(owner, {
        version: 0,
        quote,
        reuse: [],
        uses: [],
        withoutStock: true,
      }),
    ]);
    expect(actions.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
    expect((await inventory(db, id)).version).toBe(1);
  });
  it('cancelación accidental y cierre', async () => {
    const { id, owner, reserve } = await probe();
    const quote = await reserve(4, '13:00');
    await stock.start(owner, {
      version: 0,
      quote,
      reuse: [],
      uses: [],
      withoutStock: true,
    });
    await orders.status(owner, { quote, status: 'cancelled', usedPercent: 0 });
    await pool.query(
      "UPDATE business_orders SET completed_at='2025-01-21 17:00:00+00' WHERE business_id=$1",
      [id],
    );
    await shop.cash(owner, {
      kind: 'close',
      sequence: 1,
      cents: 0,
      label: '2025-01',
    });
    const book = await cashBook(pool, id);
    expect(book.entries[0].snapshot).toMatchObject({ profit: 0, closing: 0 });
  });

  it.each([0, 50, 100])(
    'concilia costo y existencias al cancelar con uso de %i por ciento',
    async (usedPercent) => {
      const { id, owner, offer, recipe, reserve } = await probe();
      await stock.purchase(owner, {
        version: 0,
        offer: offer.id,
        packs: 1,
        cents: 300,
        expiry: '2090-01-01',
      });
      const quote = await reserve(4, '10:00');
      await stock.start(owner, {
        version: 1,
        quote,
        reuse: [],
        uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
      });
      const action = { quote, status: 'cancelled' as const, usedPercent };
      await Promise.all([
        orders.status(owner, action),
        orders.status(owner, action),
      ]);
      const state = await inventory(db, id);
      expect(state.lots.reduce((sum, l) => sum + l.remaining, 0)).toBe(
        100000 - 500 * usedPercent,
      );
      expect(state.lots.every((l) => l.expiry === '2090-01-01')).toBe(true);
      const report = await shop.insights(owner, state.today.slice(0, 7));
      expect(report.cancelledCost).toBe(1.5 * usedPercent);
      expect(
        state.lots.reduce((s, l) => s + l.value, 0) + report.cancelledCost,
      ).toBe(300);
    },
  );
  it('mantiene la preferencia estricta durante la pausa', async () => {
    const { id, owner } = await probe();
    await shop.options(owner, {
      version: 0,
      manualProducts: false,
      inventoryMode: 'strict',
    });
    await shop.options(owner, {
      version: 1,
      manualProducts: false,
      inventoryMode: 'off',
    });
    const state = await inventory(db, id);
    expect(state.inventoryStrict).toBe(true);
    expect(state.pausedAt).toMatch(/^[0-9]{2}\//);
  });
  it('modifica cantidad, adicional y notas, mantiene el anticipo y protege una edición simultánea', async () => {
    const { owner, id, reserve, product, offer } = await probe();
    const quote = await reserve(4, '14:00');
    await orders.collection(owner, {
      quote,
      sequence: 1,
      cents: 300,
      method: 'cash',
      commercial: false,
    });
    const o = (await agenda(db, id)).orders[0];
    const request = {
      product: product.id,
      price: 200,
      quantity: 5,
      goal: 30,
      extra: { name: 'Rosa', cost: 20, charge: 50 },
      offers: [offer.id],
      replacement: true,
      save: false,
    };
    const plan = await shop.quote(owner, request);
    const d = {
      quote,
      revision: 0,
      version: 0,
      customer: o.customer,
      notes: 'Felicidades',
      payments: 1,
      status: 'confirmed',
      delivery: o.delivery,
      line: { ...request, expectedCost: plan.cost },
    };
    const both = await Promise.allSettled([
      shop.amend(owner, d),
      shop.amend(owner, d),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const edited = (await agenda(db, id)).orders[0];
    expect(edited).toMatchObject({
      sale: 1250,
      revision: 1,
      quantity: 5,
      notes: 'Felicidades',
      entries: [{ cents: 300 }],
      changes: [{ sale: 800 }],
    });
    expect((await cashBook(pool, id)).balance).toBe(300);
    await stock.start(owner, {
      version: 1,
      quote,
      reuse: [],
      uses: [],
      withoutStock: true,
    });
    await expect(
      shop.amend(owner, { ...d, status: 'preparing', version: 2, revision: 1 }),
    ).rejects.toThrow('preparación');
    await shop.amend(owner, {
      ...d,
      line: undefined,
      notes: 'Cambio',
      status: 'preparing',
      version: 2,
      revision: 1,
    });
    expect((await agenda(db, id)).orders[0]).toMatchObject({
      notes: 'Cambio',
      status: 'preparing',
    });
  });
  it('reintentar una receta tras perder la respuesta no crea una segunda versión', async () => {
    const { owner, offer } = await probe();
    const recipe = {
      requestId: randomUUID(),
      name: 'Galletas',
      portions: 4,
      active: 4,
      waiting: 3,
      extras: 0,
      hourly: 0,
      steps: '',
      ingredients: [{ offer: offer.id, quantity: 40 }],
    };
    const first = await shop.recipe(owner, recipe);
    expect(await shop.recipe(owner, recipe)).toEqual(first);
    await expect(
      shop.recipe(owner, { ...recipe, name: 'Otra' }),
    ).rejects.toThrow();
  });
  it('recuento físico sin un nuevo pago ni doble ajuste, conserva vencimiento y valor proporcional', async () => {
    const { id, owner, offer } = await probe();
    await stock.purchase(owner, {
      version: 0,
      offer: offer.id,
      packs: 1,
      cents: 300,
      expiry: '2090-12-01',
    });
    const lot = (await inventory(db, id)).lots[0];
    const d = { lot: lot.id, version: 1, amount: 50000 };
    await stock.recount(owner, d);
    await expect(stock.recount(owner, d)).rejects.toThrow();
    expect(await inventory(db, id)).toMatchObject({
      lots: [{ remaining: 50000, value: 150, expiry: '2090-12-01' }],
      losses: 0,
    });
    expect((await cashBook(pool, id)).balance).toBe(-300);
  });
  it('concilia el costo de receta al cobrar seis unidades y respeta el costo manual', async () => {
    const { owner, recipe, id } = await probe();
    const product = await shop.product(owner, {
      name: 'Galleta',
      recipe: recipe.id,
      portions: 1,
      price: 135,
      packaging: 15,
    });
    const item = {
      product: product.id,
      source: 'external' as const,
      quantity: 6,
      price: 135,
      unitCost: 35,
    };
    const sale = {
      version: 0,
      items: [item],
      method: 'cash' as const,
      confirm: false,
    };
    expect(await stock.counterCart(owner, sale)).toMatchObject({
      cost: 300,
      prepared: 210,
    });
    const automatic = { ...sale, items: [{ ...item, recipeTotal: 207 }] };
    await expect(
      stock.counterCart(owner, {
        ...sale,
        items: [{ ...item, recipeTotal: 206 }],
      }),
    ).rejects.toThrow('receta');
    expect(await stock.counterCart(owner, automatic)).toMatchObject({
      cost: 297,
      prepared: 207,
      packaging: 90,
      profit: 513,
    });
    const confirmed = await stock.counterCart(owner, {
      ...automatic,
      confirm: true,
      expectedCost: 297,
    });
    expect(confirmed.saved).toMatchObject([{ cost: 297 }]);
    expect(
      (
        await pool.query(
          'SELECT snapshot FROM business_quotes WHERE business_id=$1 AND id=$2',
          [id, confirmed.quote],
        )
      ).rows,
    ).toMatchObject([{ snapshot: { cost: 297, sale: 810, profit: 513 } }]);
  });
  it('una venta aparte en modo flexible conserva la porción que quedó en el lote', async () => {
    const { id, owner, product, reserve, recipe, offer } = await probe();
    const quote = await reserve(3, '14:00');
    await stock.purchase(owner, {
      version: 0,
      offer: offer.id,
      packs: 1,
      cents: 300,
    });
    await stock.start(owner, {
      version: 1,
      quote,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
    });
    await stock.finish(owner, {
      quote,
      version: 2,
      packaging: 0,
      confirm: true,
      yields: [
        { recipe: recipe.id, produced: 4, active: 5, extras: 0, keep: 1 },
      ],
    });
    const whole = await shop.product(owner, {
      name: 'Torta entera',
      recipe: recipe.id,
      portions: 4,
      packaging: 0,
      price: 800,
    });
    const sale = {
      product: whole.id,
      version: 3,
      method: 'cash' as const,
      quantity: 1,
      price: 800,
      source: 'external' as const,
      unitCost: 200,
      confirm: true,
      expectedCost: 200,
    };
    await expect(stock.counterSale(owner, sale)).rejects.toThrow();
    await stock.counterSale(owner, { ...sale, separate: true });
    expect(
      (await inventory(db, id)).lots.find((l) => l.recipe === recipe.id)
        ?.remaining,
    ).toBe(1);
    await shop.options(owner, {
      version: 4,
      manualProducts: false,
      inventoryMode: 'strict',
    });
    await expect(
      stock.counterSale(owner, {
        ...sale,
        product: product.id,
        version: 5,
        separate: true,
      }),
    ).rejects.toThrow();
  });
  it('pausar el inventario durante la preparación evita merma ficticia', async () => {
    const { owner, offer, recipe, reserve } = await probe();
    await stock.purchase(owner, {
      version: 0,
      offer: offer.id,
      packs: 1,
      cents: 300,
    });
    const quote = await reserve(1, '10:00');
    await stock.start(owner, {
      version: 1,
      quote,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
    });
    await shop.options(owner, {
      version: 2,
      inventoryMode: 'off',
      manualProducts: false,
    });
    const finish = await stock.finish(owner, {
      version: 3,
      quote,
      confirm: true,
      yields: [
        { recipe: recipe.id, produced: 4, active: 5, extras: 0, keep: 0 },
      ],
      packaging: 0,
    });
    expect(finish.results[0]).toMatchObject({ discarded: 0, untracked: 3 });
    expect(finish.total).toBe(150);
  });
  it('retira una línea sin cobros y mantiene el resto del pedido', async () => {
    const { owner, id, reserve } = await probe();
    const a = await reserve(2, '11:55'),
      b = await reserve(4, '12:00');
    const cart = randomUUID();
    await pool.query(
      'INSERT INTO business_carts(business_id,id) VALUES($1,$2)',
      [id, cart],
    );
    await pool.query(
      "UPDATE business_orders SET sale_cart=$2,delivery='2090-01-01 12:00:00-05' WHERE business_id=$1",
      [id, cart],
    );
    const line = (await agenda(db, id)).orders.find((o) => o.quote === a)!;
    await shop.amend(owner, {
      quote: a,
      revision: 0,
      version: 0,
      payments: 0,
      cartPayments: 0,
      customer: line.customer,
      status: 'confirmed',
      notes: '',
      delivery: line.delivery,
      remove: true,
    });
    const after = await agenda(db, id);
    expect(after.orders.find((o) => o.quote === a)?.status).toBe('cancelled');
    expect(after.orders.find((o) => o.quote === b)).toMatchObject({
      cart,
      status: 'confirmed',
      sale: 800,
    });
    expect((await cashBook(pool, id)).balance).toBe(0);
  });
  it('cambia una línea de un carrito sin duplicar el abono ni pisar la reserva anterior', async () => {
    const { id, owner, reserve, product, offer } = await probe();
    const first = await reserve(2, '11:55'),
      second = await reserve(4, '12:00');
    const cart = randomUUID();
    await pool.query(
      'INSERT INTO business_carts(business_id,id) VALUES ($1,$2)',
      [id, cart],
    );
    await pool.query(
      "UPDATE business_orders SET sale_cart=$2,delivery='2090-01-01 12:00:00-05' WHERE business_id=$1",
      [id, cart],
    );
    const sales = new SalesService(db, {} as CatalogService);
    await sales.payment(owner, {
      cart,
      sequence: 1,
      payment: { cents: 300, method: 'cash', reference: '' },
    });
    const before = await agenda(db, id);
    const target = before.orders.find((o) => o.quote === second)!;
    const request = {
      product: product.id,
      quantity: 5,
      price: 200,
      goal: 30,
      offers: [offer.id],
      replacement: true,
      save: false,
    };
    const plan = await shop.quote(owner, request);
    const d = {
      quote: second,
      cartPayments: 1,
      delivery: target.delivery,
      customer: target.customer,
      revision: 0,
      status: 'confirmed',
      version: 0,
      notes: 'Rosas',
      payments: target.entries.length,
      line: { ...request, expectedCost: plan.cost },
    };
    await shop.amend(owner, d);
    const after = await agenda(db, id);
    expect(after.orders.find((o) => o.quote === first)).toMatchObject({
      starts: '2090-01-01T11:45',
      finishes: '2090-01-01T11:50',
    });
    expect(after.orders.find((o) => o.quote === second)).toMatchObject({
      starts: '2090-01-01T11:50',
      sale: 1000,
      notes: 'Rosas',
    });
    expect(after.salePayments).toEqual(before.salePayments);
    expect(after.orders.find((o) => o.quote === second)).toMatchObject({
      changes: [{ through: 1, sale: 800, customerName: 'Sol' }],
    });
    expect((await cashBook(pool, id)).balance).toBe(300);
    await sales.payment(owner, {
      cart,
      sequence: 2,
      payment: { cents: 1100, method: 'cash', reference: '' },
    });
    expect((await cashBook(pool, id)).balance).toBe(1400);
  });
  it('recorrido completo con vela, compra parcial, anticipo, cambio de entrega y pago al proveedor', async () => {
    const { id, owner, reserve, offer, recipe } = await probe();
    await shop.options(owner, {
      version: 0,
      manualProducts: true,
      inventoryMode: 'off',
    });
    const item = { name: 'Vela', price: 100, portions: 1, packaging: 0 };
    const vela = await shop.product(owner, item);
    const sale = {
      product: vela.id,
      version: 1,
      quantity: 1,
      price: 100,
      method: 'cash' as const,
      source: 'external' as const,
      unitCost: 35,
      expectedCost: 35,
      confirm: true,
    };
    await stock.counterSale(owner, sale);
    await expect(stock.counterSale(owner, sale)).rejects.toThrow();
    await shop.product(owner, { ...item, previous: vela.id, price: 120 });
    await stock.purchase(owner, {
      version: 2,
      offer: offer.id,
      packs: 2,
      cents: 600,
      paid: 200,
      due: '2090-01-10',
    });
    const quote = await reserve(10, '12:00');
    const payment = {
      quote,
      cents: 500,
      method: 'cash' as const,
      commercial: false,
      sequence: 1,
    };
    await orders.collection(owner, payment);
    await orders.collection(owner, payment);
    await orders.move(owner, {
      quote,
      delivery: '2090-01-01T13:00',
      previous: '2090-01-01T12:00',
      previousBuffer: 0,
      buffer: 0,
    });
    await stock.start(owner, { version: 3, quote, reuse: [], uses: [] });
    await stock.finish(owner, {
      version: 4,
      quote,
      packaging: 0,
      confirm: true,
      yields: [
        { recipe: recipe.id, produced: 12, active: 15, extras: 0, keep: 0 },
      ],
    });
    await orders.status(owner, { quote, status: 'delivered' });
    await orders.collection(owner, {
      ...payment,
      sequence: 2,
      cents: 1500,
      method: 'transfer',
    });
    const book = await cashBook(pool, id);
    expect(book).toMatchObject({ balance: 1900, bills: [{ remaining: 400 }] });
    const bill = book.bills[0];
    await shop.cash(owner, {
      sequence: 2,
      kind: 'payment',
      bill: bill.sequence,
      label: bill.label,
      cents: 400,
    });
    expect(await cashBook(pool, id)).toMatchObject({
      balance: 1500,
      bills: [],
    });
    const accidental = await reserve(2, '15:00');
    await stock.start(owner, {
      version: 5,
      quote: accidental,
      reuse: [],
      uses: [],
    });
    await orders.status(owner, {
      quote: accidental,
      status: 'cancelled',
      usedPercent: 0,
    });
    const report = await shop.insights(owner, book.today.slice(0, 7));
    expect(report).toMatchObject({ sales: 2100, cancelledCost: 0 });
    expect((await cashBook(pool, id)).balance).toBe(1500);
  });
  it('pausa el inventario por negocio, conserva existencias y costea pedidos sin retirarlas', async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    const { id, offer, reserve, recipe } = await bakery(
      owner,
      other,
      1000,
      165,
      500,
      true,
    );
    const quote = await reserve(4, '11:00');
    const purchase = { offer: offer.id, packs: 1, cents: 165 };
    await stock.purchase(owner, { ...purchase, version: 0 });
    const options = {
      version: 1,
      inventoryMode: 'off' as const,
      manualProducts: true,
    };
    const product = { name: 'Vela', price: 200, packaging: 0, portions: 1 };
    await expect(shop.product(owner, product)).rejects.toThrow('receta');
    const preview = await stock.start(owner, {
      quote,
      version: 1,
      reuse: [],
      withoutStock: true,
    });
    expect(preview).toMatchObject({
      withoutStock: true,
      steps: [{ supplies: [{ cents: 83, missing: 0, draws: [] }] }],
    });
    await shop.options(owner, options);
    await expect(shop.options(owner, options)).rejects.toThrow('cambió');
    await shop.product(owner, product);
    await expect(shop.product(other, product)).rejects.toThrow('receta');
    await stock.purchase(owner, {
      ...purchase,
      version: 2,
      paid: 65,
      due: '2090-01-10',
    });
    expect(await cashBook(pool, id)).toMatchObject({
      days: [{ outgoing: 230 }],
      bills: [{ remaining: 100 }],
    });
    expect((await inventory(db, id)).lots).toEqual([]);
    await stock.start(owner, { quote, version: 3, reuse: [], uses: [] });
    await shop.options(owner, {
      ...options,
      version: 4,
      inventoryMode: 'strict',
    });
    const resumed = await inventory(db, id);
    expect(resumed.lots).toMatchObject([{ remaining: 100000 }]);
    expect(resumed.events).toHaveLength(1);
    const finish = {
      quote,
      version: 5,
      packaging: 0,
      confirm: true,
      yields: [
        { recipe: recipe.id, produced: 5, active: 5, extras: 0, keep: 1 },
      ],
    };
    await expect(stock.finish(owner, finish)).rejects.toThrow('sobrantes');
    finish.yields[0].keep = 0;
    await stock.finish(owner, finish);
    const next = await reserve(2, '13:00');
    await expect(
      stock.start(owner, {
        quote: next,
        version: 6,
        reuse: [],
        withoutStock: true,
      }),
    ).rejects.toThrow('inventario');
    expect((await inventory(db, id)).lots).toMatchObject([
      { remaining: 100000 },
    ]);
  });
  it('guarda el contacto con el pedido una sola vez, incluso si se reintenta', async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    const { id, product, offer } = await bakery(
      owner,
      other,
      1000,
      165,
      500,
      true,
    );
    const saved = await shop.quote(owner, {
      product: product.id,
      offers: [offer.id],
      quantity: 1,
      price: 200,
      goal: 30,
      save: true,
    });
    if (!('id' in saved) || typeof saved.id !== 'string')
      throw Error('Falta cotización');
    const booking = {
      quote: saved.id,
      delivery: '2090-03-10T12:00',
      buffer: 0,
      notes: '',
      customer: 'new',
      newCustomer: { name: 'Ana', phone: '0991234567' },
    };
    const contacts = async () =>
      (
        await pool.query<{ id: string }>(
          "SELECT id FROM business_customers WHERE business_id=$1 AND name='Ana'",
          [id],
        )
      ).rows;
    const outsider = await orders.customer(other, { name: 'Ana', phone: '' });
    await expect(
      orders.order(owner, { ...booking, customer: outsider.id }),
    ).rejects.toThrow('Elige');
    await expect(
      orders.order(owner, {
        ...booking,
        customer: outsider.id,
        newCustomer: undefined,
      }),
    ).rejects.toThrow('disponible');
    await expect(
      orders.order(owner, { ...booking, delivery: '2000-01-01T12:00' }),
    ).rejects.toThrow();
    expect(await contacts()).toHaveLength(0);
    const result = await Promise.allSettled([
      orders.order(owner, booking),
      orders.order(owner, booking),
    ]);
    expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const customers = await contacts();
    expect(customers).toHaveLength(1);
    expect((await shop.dashboard(owner)).orders).toMatchObject([
      { customer: customers[0].id },
    ]);
  });

  it.each(['nuevo', 'al terminar', 'después', 'parcial'])(
    'vincula el pago del adicional una sola vez (%s)',
    async (mode) => {
      const owner = randomUUID(),
        other = randomUUID();
      owners.push(owner, other);
      const { id, recipe, offer, product } = await bakery(
        owner,
        other,
        1000,
        165,
        500,
        true,
      );
      const before = await inventory(db, id);
      const terms = {
        product: product.id,
        offers: [offer.id],
        quantity: 4,
        price: 200,
        goal: 30,
        save: false,
      };
      const original = await shop.quote(owner, { ...terms, save: true });
      expect(original.cost).toBe(83);
      const invoice = {
        version: 0,
        ruc: '1790000000001',
        number: '001-002-000000001',
        supplier: 'Trigal',
        issued: before.today,
        purchased: before.today,
        cents: 990,
        paid: 990,
        lines: [
          {
            name: 'Harina',
            unit: 'g' as const,
            size: 1000,
            code: '001',
            description: 'HAR TRIG',
            packs: 3,
            cents: 990,
            remember: true,
            offer: offer.id,
          },
        ],
      };
      await stock.invoice(owner, invoice);
      await stock.invoice(owner, {
        ...invoice,
        version: 1,
        number: '001-002-000000002',
        issued: '2024-01-02',
        purchased: '2024-01-02',
        cents: 300,
        paid: 300,
        lines: [{ ...invoice.lines[0], cents: 300 }],
      });
      const simulation = { recipe: recipe.id, list: 200, discount: 0 };
      expect((await shop.quote(owner, { ...terms, simulation })).cost).toBe(
        165,
      );
      expect(
        (await shop.quote(owner, { ...terms, replacement: true })).cost,
      ).toBe(165);
      expect(
        (await shop.quote(owner, { ...terms, replacement: false })).cost,
      ).toBe(83);
      expect((await shop.recipeCost(owner, recipe.id)).cost).toBe(165);
      await expect(
        shop.quote(owner, {
          ...terms,
          simulation,
          expectedCost: 83,
          save: true,
        }),
      ).rejects.toThrow('Cambió');
      expect(await shop.dashboard(owner)).toMatchObject({
        offers: [{ cents: 330, recordedCents: 165, purchaseDay: before.today }],
        quotes: [{ snapshot: { cost: 83 } }],
        priceReview: [{ cost: 165, original: 83 }],
      });
      const saved = await shop.quote(owner, {
        ...terms,
        extra: { name: 'Rosas', cost: 70, charge: 100 },
        save: true,
      });
      if (!('id' in saved) || typeof saved.id !== 'string')
        throw Error('Falta cotización');
      const quote = saved.id;
      const client = await orders.customer(owner, { name: 'Ana', phone: '' });
      await orders.order(owner, {
        quote,
        customer: client.id,
        delivery: '2090-02-01T12:00',
        buffer: 0,
        notes: '',
      });
      const payment = {
        sequence: 1,
        kind: 'expense' as const,
        label: 'Rosas',
        extraQuote: quote,
        cents: 300,
      };
      await expect(shop.cash(owner, payment)).rejects.toThrow('importe real');
      const prior = mode === 'parcial' ? 100 : 300;
      if (mode !== 'nuevo')
        await shop.cash(owner, {
          ...payment,
          cents: prior,
          extraQuote: undefined,
        });
      await stock.start(owner, {
        quote,
        version: 2,
        reuse: [],
        uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
      });
      const originalDelivery = '2090-02-01T12:00';
      const move = {
        quote,
        previous: originalDelivery,
        previousBuffer: 0,
        buffer: 0,
        pickupOnly: true,
        delivery: '2090-02-02T13:00',
      };
      const beforeMove = (await agenda(db, id)).orders[0];
      await expect(
        orders.move(owner, { ...move, delivery: '2090-01-31T13:00' }),
      ).rejects.toThrow();
      await orders.move(owner, move);
      await stock.finish(owner, {
        expenseSequence: mode === 'al terminar' ? 1 : undefined,
        quote,
        version: 3,
        packaging: 0,
        confirm: true,
        extraCost: 300,
        yields: [
          { recipe: recipe.id, active: 5, extras: 0, keep: 0, produced: 4 },
        ],
      });
      await expect(orders.move(owner, move)).rejects.toThrow();
      await orders.move(owner, {
        ...move,
        previous: move.delivery,
        delivery: '2090-02-03T14:00',
      });
      expect((await agenda(db, id)).orders[0]).toMatchObject({
        starts: beforeMove.starts,
        finishes: beforeMove.finishes,
        status: 'ready',
        pickupHistory: [originalDelivery, move.delivery],
        delivery: '2090-02-03T14:00',
      });
      await orders.status(owner, { quote, status: 'delivered' });
      await expect(shop.cash(other, payment)).rejects.toThrow('importe real');
      const balance = (await cashBook(pool, id)).balance;
      if (mode === 'nuevo') {
        await expect(
          shop.cash(owner, { ...payment, cents: 280 }),
        ).rejects.toThrow('importe real');
        await Promise.all([
          shop.cash(owner, payment),
          shop.cash(owner, payment),
        ]);
      } else {
        const link = { quote, sequence: 1, cents: prior };
        await expect(shop.linkExpense(other, link)).rejects.toThrow();
        await Promise.all([
          shop.linkExpense(owner, link),
          shop.linkExpense(owner, link),
        ]);
        if (mode === 'parcial') {
          await expect(
            shop.cash(owner, { ...payment, sequence: 2 }),
          ).rejects.toThrow();
          await shop.cash(owner, { ...payment, sequence: 2, cents: 200 });
        }
      }
      const sequence = mode === 'parcial' ? 3 : 2;
      await expect(shop.cash(owner, { ...payment, sequence })).rejects.toThrow(
        'Ya registraste',
      );
      const ledger = await cashBook(pool, id);
      expect(ledger.balance).toBe(
        balance - (mode === 'nuevo' ? 300 : 300 - prior),
      );
      expect(ledger.entries.every((e) => e.extraQuote === quote)).toBe(true);
      await shop.cash(owner, {
        kind: 'expense',
        sequence,
        cents: 50,
        label: 'Otro gasto',
      });
      await shop.offer(owner, {
        name: 'Harina',
        supplier: 'Trigal',
        unit: 'g',
        size: 1000,
        cents: 400,
      });
      expect((await shop.recipeCost(owner, recipe.id)).cost).toBe(200);
      expect((await shop.quote(owner, { ...terms, simulation })).cost).toBe(
        200,
      );
      const previous = '2023-02';
      await pool.query(
        "UPDATE business_orders SET completed_at='2023-02-10T15:00Z' WHERE business_id=$1",
        [id],
      );
      await pool.query(
        "UPDATE business_cash SET day='2023-02-10' WHERE business_id=$1",
        [id],
      );
      await shop.cash(owner, {
        kind: 'close',
        sequence: sequence + 1,
        cents: 0,
        label: previous,
      });
      expect((await cashBook(pool, id)).entries.at(-1)?.snapshot).toMatchObject(
        {
          expenses: 50,
          profit: 685,
        },
      );
    },
  );
  it('fecha la salida de la compra manual y conserva el vencimiento separado', async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    const { id, offer } = await bakery(owner, other, 1000, 165, 500, true);
    const purchase = {
      offer: offer.id,
      version: 0,
      packs: 1,
      cents: 400,
      paid: 150,
      due: '2025-02-03',
      purchased: '2025-01-31',
    };
    for (const purchased of ['2099-12-01', '2025-02-30', '2025-02-04'])
      await expect(
        stock.purchase(owner, { ...purchase, purchased }),
      ).rejects.toThrow();
    await stock.purchase(owner, purchase);
    expect(await cashBook(pool, id)).toMatchObject({
      days: [{ day: purchase.purchased, outgoing: 150 }],
      bills: [{ remaining: 250, due: purchase.due }],
    });
    await shop.cash(owner, {
      kind: 'close',
      sequence: 2,
      label: '2025-01',
      cents: 0,
    });
    await expect(
      stock.purchase(owner, { ...purchase, version: 1 }),
    ).rejects.toThrow('mes abierto');
  });
  it('comparte los lotes de una presentación entre precios sin mezclar productos ni negocios', async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    const { id, recipe, offer, reserve } = await bakery(
      owner,
      other,
      1000,
      165,
      500,
      true,
    );
    const pack = {
      name: 'Harina',
      supplier: 'Trigal',
      unit: 'g' as const,
      size: 1000,
      cents: 330,
    };
    await stock.minimum(owner, {
      offer: offer.id,
      previous: 0,
      minimum: 30000,
    });
    const recent = await shop.offer(owner, pack);
    const foreign = await shop.offer(other, pack);
    const unrelated = await Promise.all([
      shop.offer(owner, { ...pack, name: 'Harina integral' }),
      shop.offer(owner, { ...pack, supplier: 'Otro' }),
      shop.offer(owner, { ...pack, size: 500 }),
      shop.offer(owner, { ...pack, unit: 'ml' }),
    ]);
    const state = await shop.dashboard(owner);
    if (!state.shop) throw Error('Falta negocio');
    expect(state.stock.versions).toEqual({ [offer.id]: recent.id });
    expect(state.offers.find((o) => o.id === recent.id)?.minimum).toBe(30000);
    await stock.minimum(owner, {
      offer: recent.id,
      previous: 30000,
      minimum: 0,
    });
    await expect(
      stock.minimum(owner, { offer: offer.id, previous: 30000, minimum: 1 }),
    ).rejects.toThrow();
    let version = 0;
    for (const item of unrelated)
      await stock.purchase(owner, {
        version: version++,
        offer: item.id,
        packs: 1,
        cents: 330,
      });
    await stock.purchase(other, {
      version: 0,
      offer: foreign.id,
      packs: 1,
      cents: 330,
    });
    const quote = await reserve(4, '11:00');
    const plan = () => stock.start(owner, { version, quote, reuse: [] });
    expect((await plan()).steps[0].supplies[0].missing).toBe(50000);
    await stock.invoice(owner, {
      version: version++,
      ruc: '1790000000001',
      number: '001-002-000000001',
      supplier: pack.supplier,
      issued: state.stock.today,
      purchased: state.stock.today,
      cents: 330,
      paid: 0,
      due: '2090-01-01',
      lines: [
        {
          ...pack,
          code: '001',
          description: 'HAR TRIG',
          packs: 1,
          remember: true,
          offer: recent.id,
        },
      ],
    });
    const batch = {
      version,
      recipe: recipe.id,
      batches: 1,
      produced: 4,
      confirm: false,
    };
    expect(await stock.batch(owner, batch)).toMatchObject({
      missing: false,
      materials: 165,
    });
    const supplied = (await plan()).steps[0].supplies[0];
    expect(supplied).toMatchObject({ offer: offer.id, missing: 0, cents: 165 });
    const lot = supplied.draws[0].lot;
    await pool.query(
      "UPDATE business_lots SET expiry='2000-01-01' WHERE business_id=$1 AND id=$2",
      [id, lot],
    );
    expect((await plan()).steps[0].supplies[0].missing).toBe(50000);
    await pool.query(
      'UPDATE business_lots SET expiry=NULL WHERE business_id=$1 AND id=$2',
      [id, lot],
    );
    await stock.purchase(owner, {
      version: version++,
      offer: offer.id,
      packs: 1,
      cents: 165,
      expiry: '2090-01-01',
    });
    await pool.query(
      'UPDATE business_lots SET remaining=20000 WHERE business_id=$1 AND offer=$2',
      [id, offer.id],
    );
    const run = await stock.start(owner, {
      version: version++,
      quote,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
    });
    expect(run.steps[0].supplies[0]).toMatchObject({
      cents: 132,
      draws: [
        { amount: 20000, cents: 33 },
        { lot, amount: 30000, cents: 99 },
      ],
    });
    const after = await inventory(db, id);
    expect(after.lots.find((l) => l.id === lot)?.remaining).toBe(70000);
    expect(
      after.lots.filter((l) => unrelated.some((i) => i.id === l.offer)),
    ).toHaveLength(4);
    const order = {
      version,
      number: 1,
      offer: offer.id,
      packs: 1,
      expected: '2090-05-01',
    };
    await stock.supply(owner, order);
    await expect(
      stock.supply(owner, { ...order, number: 2, offer: recent.id }),
    ).rejects.toThrow('pendiente');
  });
  it('mantiene el encargo privado y actualiza solo la cotización nueva de una preparación', async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    const { recipe } = await bakery(owner, other, 1000, 400, 500);
    const cake = await shop.recipe(owner, {
      name: 'Torta',
      portions: 1,
      active: 1,
      waiting: 0,
      hourly: 0,
      extras: 0,
      steps: '',
      ingredients: [],
      components: [{ recipe: recipe.id, quantity: 4 }],
    });
    const product = await shop.product(owner, {
      recipe: cake.id,
      portions: 1,
      name: 'Torta',
      price: 2800,
      packaging: 120,
    });
    const customer = await orders.customer(owner, { name: 'Ana', phone: '' });
    const input = {
      product: product.id,
      quantity: 2,
      price: 2800,
      goal: 30,
      offers: [],
      extra: { name: 'Rosas', cost: 300, charge: 500 },
      day: '2090-02-01',
      customer: customer.id,
      notes: 'Lilas',
      replacement: true,
      save: false,
    };
    const initial = await shop.quote(owner, input);
    expect(initial).toMatchObject({ cost: 1240, sale: 6600, price: 3300 });
    const photo = (
      await sharp({
        create: { width: 4, height: 4, channels: 3, background: 'red' },
      })
        .jpeg()
        .toBuffer()
    ).toString('base64');
    await shop.quote(owner, {
      ...input,
      save: true,
      photo,
      expectedCost: initial.cost,
    });
    const panel = await shop.dashboard(owner);
    if (!panel.shop) throw Error('Falta el negocio');
    const saved = panel.quotes[0];
    expect(saved.snapshot).toMatchObject({
      client: 'Ana',
      notes: 'Lilas',
      day: input.day,
      reference: true,
    });
    expect(saved.snapshot).not.toHaveProperty('photo');
    expect(
      (await shop.photo(owner, saved.id, 'business_quotes')).photo,
    ).toBeTruthy();
    await expect(
      shop.photo(other, saved.id, 'business_quotes'),
    ).rejects.toThrow();
    await expect(
      shop.quote(owner, { ...input, customer: randomUUID() }),
    ).rejects.toThrow('cliente');
    await expect(
      shop.quote(owner, { ...input, day: '2090-02-30' }),
    ).rejects.toThrow('fecha');
    await shop.offer(owner, {
      name: 'Harina',
      supplier: 'Trigal',
      unit: 'g',
      size: 1000,
      cents: 800,
    });
    await expect(
      shop.quote(owner, { ...input, save: true, expectedCost: initial.cost }),
    ).rejects.toThrow('Cambió el costo');
    expect(await shop.quote(owner, input)).toMatchObject({
      pricing: { original: 1240, names: ['Harina'] },
      cost: 1640,
      sale: 6600,
      profit: 4960,
    });
    expect(
      (await shop.quote(owner, { ...input, replacement: false })).cost,
    ).toBe(1240);
    expect(await shop.dashboard(owner)).toMatchObject({ quotes: [saved] });
  });
  it('revisa una torta sin guardarla y agrupa el relleno compartido antes de costear', async () => {
    const owner = randomUUID(),
      other = randomUUID();
    owners.push(owner, other);
    const { offer } = await bakery(owner, other, 1000, 400, 500);
    const base = {
      name: 'Crema',
      portions: 10,
      active: 10,
      waiting: 20,
      hourly: 600,
      extras: 50,
      steps: '',
      ingredients: [{ offer: offer.id, quantity: 500 }],
    };
    const cream = await shop.recipe(owner, base);
    const filling = await shop.recipe(owner, {
      ...base,
      name: 'Relleno',
      portions: 1,
      active: 5,
      waiting: 0,
      extras: 0,
      ingredients: [],
      components: [{ recipe: cream.id, quantity: 4 }],
    });
    const draft = {
      ...base,
      name: 'Torta',
      active: 15,
      waiting: 0,
      extras: 0,
      ingredients: [],
      components: [
        { recipe: filling.id, quantity: 1 },
        { recipe: cream.id, quantity: 3 },
      ],
    };
    const before = await shop.dashboard(owner);
    const { parts, ...totals } = await shop.previewRecipe(owner, draft);
    expect(parts).toMatchObject([
      { id: cream.id, required: 7, batches: 1, spare: 3, minutes: 30 },
      { id: filling.id, required: 1, batches: 1, spare: 0, minutes: 5 },
    ]);
    expect(totals).toEqual({
      cost: 550,
      materials: 200,
      labor: 300,
      extras: 50,
      active: 30,
      waiting: 20,
    });
    const more = await shop.previewRecipe(owner, {
      ...draft,
      components: [draft.components[0], { recipe: cream.id, quantity: 7 }],
    });
    expect(more.parts[0]).toMatchObject({ batches: 2, required: 11, spare: 9 });
    expect(more.cost).toBe(900);
    await expect(shop.previewRecipe(other, draft)).rejects.toThrow(
      'no disponible',
    );
    await expect(
      shop.previewRecipe(owner, { ...draft, previous: cream.id }),
    ).rejects.toThrow('sí misma');
    const after = await shop.dashboard(owner);
    if (!before.shop || !after.shop) throw Error('Falta el negocio');
    expect(after.recipes).toEqual(before.recipes);
    expect(after.stock).toEqual(before.stock);
    const saved = await shop.recipe(owner, draft);
    expect(await shop.recipeCost(owner, saved.id)).toEqual(totals);
    const uses = [
      { role: 'filling', quantity: 4 },
      { role: 'finish', quantity: 3 },
    ];
    const custom = {
      ...draft,
      components: [
        { recipe: cream.id, quantity: 7, uses },
        {
          recipe: saved.id,
          quantity: 1,
          uses: [{ role: 'base', quantity: 1 }],
        },
      ],
    };
    await expect(
      shop.previewRecipe(owner, {
        ...custom,
        components: [{ recipe: cream.id, quantity: 1, uses }],
      }),
    ).rejects.toThrow('distribución');
    const cake = await shop.recipe(owner, custom);
    const item = await shop.product(owner, {
      recipe: cake.id,
      portions: 10,
      name: 'Torta con crema',
      price: 1800,
      packaging: 100,
    });
    const quote = await shop.quote(owner, {
      product: item.id,
      quantity: 1,
      price: 1800,
      goal: 30,
      offers: [],
      save: true,
    });
    expect(quote.recipe.components).toEqual(custom.components);
    expect(
      quote.preparations.find((p) => p.recipe.id === cream.id),
    ).toMatchObject({ required: 14, batches: 2, spare: 6 });
    const customer = await orders.customer(owner, { name: 'Ana', phone: '' });
    const panel = await shop.dashboard(owner);
    if (!panel.shop) throw Error('Falta negocio');
    const notes = 'Rosas lilas y mariposas doradas';
    await orders.order(owner, {
      customer: customer.id,
      quote: panel.quotes[0].id,
      notes,
      delivery: '2090-03-01T15:00',
      buffer: 0,
    });
    expect(await shop.dashboard(owner)).toMatchObject({
      orders: [{ notes }],
      quotes: [{ snapshot: { recipe: { components: custom.components } } }],
    });
    const repeat = await shop.quote(owner, {
      product: item.id,
      quantity: 1,
      price: 1800,
      goal: 30,
      offers: [],
      save: true,
    });
    if (!('id' in repeat) || typeof repeat.id !== 'string')
      throw Error('Falta cotización');
    expect(repeat.cost).toEqual(quote.cost);
    expect(JSON.stringify(repeat)).not.toContain(notes);
    await orders.order(owner, {
      customer: customer.id,
      quote: repeat.id,
      notes: '',
      delivery: '2090-03-03T15:00',
      buffer: 0,
    });
    const reloaded = await shop.dashboard(owner);
    if (!reloaded.shop) throw Error('Falta negocio');
    expect(reloaded.orders.find((o) => o.quote === repeat.id)?.notes).toBe('');
    expect(reloaded.recipes.find((r) => r.id === cake.id)?.steps).not.toContain(
      notes,
    );
  });
  it('cotiza la torta entera o por porciones y descuenta una sola tanda al venderla', async () => {
    const owner = randomUUID();
    owners.push(owner);
    await pool.query(
      "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Dulce','Taller',$2,$3,'!')",
      [
        owner,
        String(Math.floor(Math.random() * 9e9) + 1e9),
        owner + '@example.invalid',
      ],
    );
    const { id } = await shop.create(owner, 'Dulce Taller', 'preparations');
    const { id: offer } = await shop.offer(owner, {
      name: 'Mezcla de chocolate',
      supplier: 'Trigal',
      unit: 'g',
      size: 1000,
      cents: 800,
    });
    await stock.purchase(owner, {
      version: 0,
      offer,
      packs: 1,
      cents: 800,
      paid: 800,
    });
    const { id: recipe } = await shop.recipe(owner, {
      name: 'Torta de chocolate',
      portions: 12,
      active: 30,
      waiting: 40,
      hourly: 600,
      extras: 100,
      steps: '',
      ingredients: [{ offer, quantity: 500 }],
    });
    expect(await shop.recipeCost(owner, recipe)).toMatchObject({ cost: 800 });
    const cake = await shop.product(owner, {
      name: 'Torta completa',
      recipe,
      portions: 12,
      price: 1500,
      packaging: 100,
    });
    const slice = await shop.product(owner, {
      name: 'Porción',
      recipe,
      portions: 1,
      price: 150,
      packaging: 10,
    });
    const quote = { offers: [offer], save: false, goal: 30 };
    expect(
      await shop.quote(owner, {
        ...quote,
        product: cake.id,
        price: 1500,
        quantity: 1,
      }),
    ).toMatchObject({ cost: 900 });
    expect(
      await shop.quote(owner, {
        ...quote,
        product: slice.id,
        price: 150,
        quantity: 12,
      }),
    ).toMatchObject({ cost: 920 });
    await stock.batch(owner, {
      recipe,
      version: 1,
      batches: 1,
      produced: 12,
      confirm: true,
      expectedCost: 800,
      expiry: '2090-01-01',
    });
    await stock.counterSale(owner, {
      product: cake.id,
      version: 2,
      source: 'stock',
      quantity: 1,
      price: 1500,
      method: 'cash',
      confirm: true,
      expectedCost: 900,
    });
    const state = await inventory(db, id);
    expect(state.lots.filter((l) => l.remaining)).toMatchObject([
      { offer, remaining: 50000, value: 400 },
    ]);
    const book = await cashBook(pool, id);
    expect(book.balance).toBe(700);
    expect(await shop.insights(owner, book.today.slice(0, 7))).toMatchObject({
      sales: 1500,
      cost: 900,
      profit: 600,
    });
  });
  it('prepara sin pedidos, guarda el rendimiento real y vende sin volver a consumir', async () => {
    const a = randomUUID(),
      b = randomUUID();
    owners.push(a, b);
    const { id, offer, recipe, product } = await bakery(a, b, 1000, 400, 500);
    const batch = {
      recipe: recipe.id,
      version: 0,
      batches: 2,
      produced: 7,
      confirm: false,
      expiry: '2090-01-01',
    };
    await expect(stock.batch(b, batch)).rejects.toThrow('receta');
    expect(await stock.batch(a, batch)).toMatchObject({
      missing: true,
      supplies: [{ missing: 100000 }],
    });
    await expect(
      stock.batch(a, { ...batch, confirm: true, expectedCost: 0 }),
    ).rejects.toThrow('Faltan');
    await stock.opening(a, {
      version: 0,
      offer: offer.id,
      amount: 100000,
      cents: 420,
    });
    const preview = { ...batch, version: 1 };
    await expect(
      stock.batch(a, { ...preview, expiry: '2000-01-01' }),
    ).rejects.toThrow('caducidad');
    expect(await stock.batch(a, preview)).toMatchObject({
      missing: false,
      total: 420,
      output: [{ amount: 7, cents: 420 }],
    });
    const save = { ...preview, confirm: true, expectedCost: 420 };
    await expect(
      stock.batch(a, { ...save, expectedCost: 400 }),
    ).rejects.toThrow('costo');
    expect((await inventory(db, id)).version).toBe(1);
    const race = await Promise.allSettled([
      stock.batch(a, save),
      stock.batch(a, save),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await inventory(db, id)).toMatchObject({
      version: 2,
      lots: [
        { recipe: recipe.id, remaining: 7, value: 420, expiry: batch.expiry },
      ],
      usage: { [offer.id]: 100000 },
    });
    expect(await shop.dashboard(a)).toMatchObject({ orders: [], quotes: [] });
    expect((await cashBook(pool, id)).balance).toBe(0);
    await stock.counterSale(a, {
      product: product.id,
      version: 2,
      source: 'stock',
      quantity: 2,
      price: 200,
      method: 'cash',
      confirm: true,
      expectedCost: 120,
    });
    expect(await inventory(db, id)).toMatchObject({
      version: 3,
      lots: [{ remaining: 5, value: 300 }],
      usage: { [offer.id]: 100000 },
    });
    expect((await cashBook(pool, id)).balance).toBe(400);
  });
  it('cobra una sola vez varias presentaciones sin catálogo web', async () => {
    const a = randomUUID(),
      b = randomUUID();
    owners.push(a, b);
    const {
      id,
      recipe,
      offer,
      reserve,
      product: single,
    } = await bakery(a, b, 1000, 400, 500);
    const product = await shop.product(a, {
      name: 'Caja de dos',
      recipe: recipe.id,
      portions: 2,
      price: 300,
      packaging: 20,
    });
    await stock.opening(a, {
      version: 0,
      offer: offer.id,
      amount: 100000,
      cents: 400,
    });
    const quote = await reserve(1, '11:00');
    await stock.start(a, {
      version: 1,
      quote,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
    });
    await stock.finish(a, {
      version: 2,
      quote,
      confirm: true,
      packaging: 0,
      yields: [
        { recipe: recipe.id, active: 5, extras: 0, produced: 4, keep: 3 },
      ],
    });

    const box = {
      product: product.id,
      quantity: 1,
      price: 300,
      source: 'stock' as const,
    };
    const bread = { ...box, product: single.id, price: 200 };
    const sale = {
      version: 3,
      method: 'cash' as const,
      confirm: false,
      items: [box, bread],
    };
    await expect(
      stock.counterCart(a, {
        ...sale,
        items: [box, { ...bread, quantity: 2 }],
      }),
    ).rejects.toThrow('Faltan');
    await expect(
      stock.counterCart(a, { ...sale, items: [box, box] }),
    ).rejects.toThrow('repetido');
    await expect(
      stock.counterCart(a, {
        ...sale,
        items: [box, { ...bread, source: 'external', unitCost: 20 }],
      }),
    ).rejects.toThrow('Ya hay');
    expect(await stock.counterCart(a, sale)).toMatchObject({
      cost: 170,
      prepared: 150,
      packaging: 20,
      sale: 500,
      profit: 330,
    });
    const save = { ...sale, confirm: true, expectedCost: 170 };
    await expect(
      stock.counterCart(a, { ...save, expectedCost: 150 }),
    ).rejects.toThrow('costo');
    expect((await inventory(db, id)).version).toBe(3);
    expect((await cashBook(pool, id)).balance).toBe(0);
    const race = await Promise.allSettled([
      stock.counterCart(a, save),
      stock.counterCart(a, save),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const current = await inventory(db, id);
    expect(current).toMatchObject({
      version: 5,
      lots: [{ offer: offer.id, remaining: 50000 }],
    });
    expect((await cashBook(pool, id)).balance).toBe(500);
    const dashboard = await shop.dashboard(a);
    const cart = race.find((r) => r.status === 'fulfilled')?.value.cart;
    expect(typeof cart).toBe('string');
    expect(dashboard).toMatchObject({
      salePayments: [{ cart, sequence: 1, cents: 500 }],
    });
    const { rows } = await pool.query<{ quantity: number }>(
      "SELECT count(*)::int AS quantity FROM business_orders WHERE business_id=$1 AND sale_cart=$2 AND status='delivered'",
      [id, cart],
    );
    expect(rows[0].quantity).toBe(2);
    const day = (await cashBook(pool, id)).today;
    expect(await shop.insights(a, day.slice(0, 7))).toMatchObject({
      saleCount: 1,
      sales: 500,
      cost: 170,
      profit: 330,
      collected: 500,
    });
  });
  it('vende porciones listas una sola vez, sin otra tanda ni otro consumo', async () => {
    const a = randomUUID(),
      b = randomUUID();
    owners.push(a, b);
    const {
      id,
      recipe,
      offer,
      reserve,
      product: single,
    } = await bakery(a, b, 1000, 400, 500);
    const product = await shop.product(a, {
      name: 'Caja de dos',
      recipe: recipe.id,
      portions: 2,
      price: 300,
      packaging: 20,
    });
    await stock.opening(a, {
      version: 0,
      offer: offer.id,
      amount: 100000,
      cents: 400,
    });
    const quote = await reserve(1, '11:00');
    await stock.start(a, {
      version: 1,
      quote,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 50000 }],
    });
    await stock.finish(a, {
      version: 2,
      quote,
      confirm: true,
      packaging: 0,
      yields: [
        { recipe: recipe.id, active: 5, extras: 0, produced: 4, keep: 3 },
      ],
    });
    const sale = {
      product: product.id,
      version: 3,
      quantity: 1,
      price: 300,
      source: 'stock' as const,
      method: 'cash' as const,
      confirm: false,
    };
    await expect(stock.counterSale(b, { ...sale, version: 0 })).rejects.toThrow(
      'producto',
    );
    await expect(
      stock.counterSale(a, { ...sale, quantity: 2 }),
    ).rejects.toThrow('Faltan');
    await expect(
      stock.counterSale(a, { ...sale, source: 'external', unitCost: 60 }),
    ).rejects.toThrow('Ya hay');
    const preview = await stock.counterSale(a, sale);
    expect(preview).toMatchObject({
      cost: 120,
      prepared: 100,
      packaging: 20,
      sale: 300,
      remaining: 1,
      profit: 180,
    });
    const save = { ...sale, confirm: true, expectedCost: 120 };
    await expect(
      stock.counterSale(a, { ...save, expectedCost: 110 }),
    ).rejects.toThrow('costo');
    expect((await inventory(db, id)).version).toBe(3);
    expect((await cashBook(pool, id)).balance).toBe(0);
    const race = await Promise.allSettled([
      stock.counterSale(a, save),
      stock.counterSale(a, save),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const current = await inventory(db, id);
    expect(current.lots).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ recipe: recipe.id, remaining: 1, value: 50 }),
        expect.objectContaining({
          offer: offer.id,
          remaining: 50000,
          value: 200,
        }),
      ]),
    );
    expect((await cashBook(pool, id)).balance).toBe(300);
    const catalog = new SubscriptionsService(db);
    expect((await catalog.mine(a)).home.deliveries).toEqual({
      open: 1,
      next: '2090-01-01T11:00',
    });
    expect((await catalog.mine(b)).home.deliveries).toEqual({
      open: 0,
      next: null,
    });
    const day = (await cashBook(pool, id)).today;
    expect(await shop.insights(a, day.slice(0, 7))).toMatchObject({
      count: 1,
      sales: 300,
      cost: 120,
      profit: 180,
      collected: 300,
    });
    const dashboard = await shop.dashboard(a);
    expect(dashboard).toMatchObject({ quotes: [{ id: quote }] });
    if (!dashboard.shop) throw Error('Falta el negocio');
    expect(dashboard.orders).toContainEqual(
      expect.objectContaining({
        status: 'delivered',
        sale: 300,
        entries: [expect.objectContaining({ cents: 300, method: 'cash' })],
      }),
    );
    await pool.query(
      "UPDATE business_lots SET expiry='2000-01-01' WHERE business_id=$1 AND recipe=$2",
      [id, recipe.id],
    );
    await expect(
      stock.counterSale(a, { ...sale, product: single.id, version: 4 }),
    ).rejects.toThrow('Faltan');
    const outside = {
      ...sale,
      version: 4,
      source: 'external' as const,
      unitCost: 130,
      method: 'transfer' as const,
    };
    await stock.counterSale(a, {
      ...outside,
      confirm: true,
      expectedCost: 150,
    });
    expect((await cashBook(pool, id)).balance).toBe(600);
    expect((await inventory(db, id)).lots).toEqual(
      expect.arrayContaining(
        current.lots.map((l) =>
          l.recipe ? { ...l, expiry: '2000-01-01' } : l,
        ),
      ),
    );
  });
  it('abre una bolsa ya existente sin pago ni deuda y descuenta solo el consumo', async () => {
    const [a, b] = [randomUUID(), randomUUID()];
    owners.push(a, b);
    const { id, recipe, offer, reserve } = await bakery(a, b, 1000, 200, 250);
    const opening = { version: 0, offer: offer.id, amount: 75000, cents: 150 };
    await expect(stock.opening(b, opening)).rejects.toThrow('Ingrediente');
    await expect(
      stock.opening(a, { ...opening, expiry: '2000-01-01' }),
    ).rejects.toThrow('caducó');
    const eggs = await shop.offer(a, {
      name: 'Huevos',
      supplier: 'Trigal',
      unit: 'u',
      size: 12,
      cents: 300,
    });
    await expect(
      stock.opening(a, { ...opening, offer: eggs.id, amount: 150 }),
    ).rejects.toThrow('enteras');
    const race = await Promise.allSettled([
      stock.opening(a, opening),
      stock.opening(a, opening),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await expect(stock.opening(a, { ...opening, version: 1 })).rejects.toThrow(
      'Ya registraste',
    );
    expect(await inventory(db, id)).toMatchObject({
      openings: [offer.id],
      events: [{ kind: 'opening' }],
      lots: [{ remaining: 75000, value: 150 }],
    });
    expect(
      (
        await pool.query('SELECT 1 FROM business_cash WHERE business_id=$1', [
          id,
        ])
      ).rowCount,
    ).toBe(0);
    expect(await cashBook(pool, id)).toMatchObject({
      balance: 0,
      bills: [],
      days: [],
    });
    const updated = await shop.offer(a, {
      name: 'HARINA',
      supplier: 'Trigal',
      size: 1000,
      unit: 'g',
      cents: 240,
    });
    expect((await inventory(db, id)).openings).toContain(updated.id);
    await expect(
      stock.opening(a, { ...opening, version: 1, offer: updated.id }),
    ).rejects.toThrow('Ya registraste');
    const quote = await reserve(4, '10:00');
    await stock.start(a, {
      quote,
      version: 1,
      reuse: [],
      uses: [{ recipe: recipe.id, offer: offer.id, amount: 25000 }],
    });
    expect((await inventory(db, id)).lots).toMatchObject([
      { remaining: 50000, value: 100 },
    ]);
  });
  it('protege compras y consumos concurrentes y conserva la cotización al reutilizar sobrantes', async () => {
    const { id, recipe, offer, reserve } = await bakery(a, b, 500, 300, 500);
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
    await pool.query(
      "UPDATE business_lots SET expiry='2000-01-01' WHERE business_id=$1",
      [id],
    );
    await expect(stock.start(a, start)).rejects.toThrow('existencias');
    expect((await inventory(db, id)).lots[0]).toMatchObject({
      expiry: '2000-01-01',
      remaining: 50000,
    });
    await pool.query(
      "UPDATE business_lots SET expiry=(now() AT TIME ZONE 'America/Guayaquil')::date WHERE business_id=$1",
      [id],
    );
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
        {
          recipe: recipe.id,
          active: 5,
          extras: 0,
          produced: 4,
          keep: 1,
          expiry: '2090-02-01',
        },
      ],
    };
    for (const expiry of ['2000-01-01', '2090-02-30'])
      await expect(
        stock.finish(a, {
          ...finish,
          yields: [{ ...finish.yields[0], expiry }],
        }),
      ).rejects.toThrow();
    expect((await stock.finish(a, { ...finish, confirm: false })).total).toBe(
      300,
    );
    expect((await inventory(db, id)).lots).toHaveLength(0);
    await stock.finish(a, finish);
    await expect(stock.finish(a, finish)).rejects.toThrow('cambió');
    const [lot] = (await inventory(db, id)).lots;
    expect(lot.expiry).toBe('2090-02-01');
    await pool.query(
      "UPDATE business_lots SET expiry='2000-01-01' WHERE id=$1",
      [lot.id],
    );
    await expect(
      stock.start(a, { version: 3, quote: second, reuse: [lot.id], uses: [] }),
    ).rejects.toThrow();
    await pool.query(
      "UPDATE business_lots SET expiry='2090-02-01' WHERE id=$1",
      [lot.id],
    );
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
    await stock.purchase(a, { ...purchase, cents: 500, version: 5 });
    const [raw] = (await inventory(db, id)).lots;
    await stock.discard(a, {
      version: 6,
      lot: raw.id,
      amount: 12500,
      reason: 'Daño',
    });
    expect((await inventory(db, id)).lots[0]).toMatchObject({
      remaining: 37500,
      value: 375,
    });

    // La entrega ocurrió antes del cambio de mes en Guayaquil, aunque la agenda sea de 2090.
    await orders.status(a, { quote, status: 'delivered' });
    await orders.status(a, { quote: second, status: 'cancelled' });
    expect(await inventory(db, id)).toMatchObject({
      usage: { [offer.id]: 50000 },
      losses: 125,
    });
    await orders.collection(a, {
      quote,
      cents: 300,
      sequence: 1,
      method: 'cash',
    });
    await orders.collection(a, {
      quote,
      cents: -50,
      sequence: 2,
      method: 'cash',
    });
    await pool.query(
      "UPDATE business_orders SET completed_at='2027-01-01T04:59:59Z' WHERE business_id=$1 AND completed_at IS NOT NULL",
      [id],
    );
    await pool.query(
      "UPDATE business_collections SET created_at='2027-01-01T05:00:00Z' WHERE business_id=$1",
      [id],
    );
    // El panel debe incluir también compras anteriores a los 50 movimientos visibles.
    for (let version = 7; version < 55; version++) {
      await stock.discard(a, {
        version,
        lot: raw.id,
        amount: 1,
        reason: 'Prueba de redondeo',
      });
    }
    expect((await inventory(db, id)).events).toHaveLength(50);
    await pool.query(
      "UPDATE business_stock_events SET created_at=CASE WHEN version=1 THEN '2026-11-01T06:00:00Z'::timestamptz ELSE '2026-12-01T06:00:00Z'::timestamptz END WHERE business_id=$1",
      [id],
    );
    expect(await shop.insights(a, '2026-12')).toMatchObject({
      count: 1,
      sales: 600,
      cost: 300,
      profit: 300,
      losses: 125,
      cancelledCost: 100,
      products: [{ name: 'Pan', quantity: 3, profit: 300 }],
      waste: [{ keep: 1, discarded: 0 }],
      collected: 0,
      purchases: 500,
      prices: [{ name: 'Harina', previous: 800, current: 1000 }],
    });
    expect(await shop.insights(a, '2027-01')).toMatchObject({
      sales: 0,
      collected: 300,
      refunds: 50,
      prices: [],
    });
    expect(await shop.insights(b, '2026-12')).toMatchObject({
      sales: 0,
      products: [],
      losses: 0,
      purchases: 0,
      prices: [],
      waste: [],
    });
    await expect(shop.insights(a, '2026-13')).rejects.toThrow('Mes');
  });

  it('separa proveedores, conserva el origen del lote y pagina sin duplicados', async () => {
    const { id, item } = await supplierShop();
    const target = await shop.offer(id, item);
    const real = await shop.offer(id, { ...item, supplier: 'Sur', size: 250 });
    const other = await shop.offer(id, { ...item, unit: 'ml' });
    const wrong = await shop.offer(id, { ...item, name: 'Azúcar' });
    const contact = {
      offer: real.id,
      revision: 0,
      contact: 'Sol',
      phone: '0999999999',
      notes: 'Lunes',
    };
    await stock.contact(id, contact);
    await expect(stock.contact(id, contact)).rejects.toThrow('cambió');
    await expect(stock.contact(b, contact)).rejects.toThrow();
    const body = {
      offer: real.id,
      replace: target.id,
      version: 0,
      packs: 2,
      cents: 400,
      equivalent: true,
    };
    for (const replace of [other.id, wrong.id, randomUUID()]) {
      await expect(stock.purchase(id, { ...body, replace })).rejects.toThrow(
        'equivalencia',
      );
    }
    await expect(
      stock.purchase(id, { ...body, equivalent: false }),
    ).rejects.toThrow('equivalencia');
    await stock.purchase(id, body);
    expect(
      (await inventory(db, (await shop.summary(id))!.id)).lots[0],
    ).toMatchObject({
      offer: target.id,
      purchasedOffer: real.id,
      remaining: 50000,
      value: 400,
    });
    for (let version = 1; version <= 20; version++)
      await stock.purchase(id, {
        offer: real.id,
        packs: 1,
        cents: 200,
        version,
      });
    const first = await stock.supplier(id, { offer: real.id, before: 0 });
    expect(first).toMatchObject({
      profile: { contact: 'Sol', revision: 1 },
      more: true,
    });
    expect(first.history).toHaveLength(20);
    expect(
      await stock.supplier(id, { offer: real.id, before: 2 }),
    ).toMatchObject({
      more: false,
      history: [
        { version: 1, detail: { supplier: 'Sur', replaces: target.id } },
      ],
    });
    expect(
      (await stock.supplier(id, { offer: target.id, before: 0 })).history,
    ).toHaveLength(0);
  });
  async function supplierShop() {
    const id = randomUUID();
    owners.push(id);
    await pool.query(
      "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Taller','Demo',$2,$3,'!')",
      [
        id,
        String(Math.floor(Math.random() * 9e9) + 1e9),
        id + '@example.invalid',
      ],
    );
    await shop.create(id, 'Taller');
    const item = {
      name: 'Harina',
      supplier: 'Trigal',
      unit: 'g',
      size: 500,
      cents: 300,
    };
    return { id, item };
  }
  it('separa compras directas a crédito, abonos y órdenes pendientes del mismo proveedor', async () => {
    const { id, item } = await supplierShop();
    const offer = (await shop.offer(id, item)).id;
    await stock.supply(id, {
      offer,
      number: 1,
      version: 0,
      packs: 3,
      expected: '2027-01-03',
    });
    const purchase = {
      offer,
      version: 0,
      packs: 2,
      cents: 600,
      paid: 150,
      due: '2027-01-04',
    };
    for (const invalid of [
      { paid: 601 },
      { paid: -1 },
      { due: undefined },
      { due: '2027-02-30' },
      { paid: 600 },
    ])
      await expect(
        stock.purchase(id, { ...purchase, ...invalid }),
      ).rejects.toThrow();
    const results = await Promise.allSettled([
      stock.purchase(id, purchase),
      stock.purchase(id, purchase),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await stock.purchase(id, { ...purchase, version: 1, paid: 0 });
    expect(await shop.dashboard(id)).toMatchObject({
      stock: {
        version: 2,
        supplies: [
          { number: 3, received: 2 },
          { number: 2, received: 2 },
          { number: 1, received: 0 },
        ],
      },
      cash: {
        balance: -150,
        bills: [
          {
            supply: 2,
            remaining: 450,
            supplier: item.supplier,
            item: item.name,
          },
          { supply: 3, remaining: 600 },
        ],
      },
    });
    const payment = {
      kind: 'payment' as const,
      sequence: 3,
      bill: 1,
      label: '#2 ' + item.supplier,
      cents: 200,
    };
    await shop.cash(id, payment);
    await shop.cash(id, payment);
    await expect(
      shop.cash(id, { ...payment, sequence: 4, cents: 251 }),
    ).rejects.toThrow();
    await shop.cash(id, { ...payment, sequence: 4, cents: 250 });
    expect((await stock.supplier(id, { offer, before: 0 })).totals).toEqual({
      purchased: 1200,
      remaining: 600,
    });
    expect(await shop.dashboard(id)).toMatchObject({
      cash: {
        balance: -600,
        bills: [{ supply: 3, remaining: 600 }],
        days: [
          {
            incoming: 0,
            outgoing: 600,
            movements: { purchase: -150, payment: -450 },
          },
        ],
      },
    });
  });

  it('recibe una sola vez, registra solo el pago en caja y conserva la deuda al cancelar el resto', async () => {
    const { id, item } = await supplierShop();
    const other = await supplierShop();
    const offer = (await shop.offer(id, item)).id;
    const order = {
      offer,
      number: 1,
      version: 0,
      packs: 4,
      expected: '2026-12-29',
    };
    await expect(stock.supply(other.id, order)).rejects.toThrow();
    await expect(
      stock.supply(id, { ...order, expected: '2026-02-30' }),
    ).rejects.toThrow();
    await stock.supply(id, order);
    await expect(stock.supply(id, { ...order, number: 2 })).rejects.toThrow();
    const part = {
      cancel: false,
      number: 1,
      version: 0,
      packs: 2,
      cents: 600,
      paid: 150,
      due: '2027-01-05',
    };
    await expect(stock.receive(id, { ...part, paid: 601 })).rejects.toThrow();
    await expect(stock.receive(id, { ...part, packs: 5 })).rejects.toThrow();
    await expect(
      stock.receive(id, { ...part, due: '2027-02-30' }),
    ).rejects.toThrow();
    const results = await Promise.allSettled([
      stock.receive(id, part),
      stock.receive(id, part),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await shop.dashboard(id)).toMatchObject({
      stock: {
        version: 1,
        lots: [{ remaining: 100000, value: 600 }],
        supplies: [{ received: 2 }],
      },
      cash: { balance: -150, bills: [{ remaining: 450, supply: 1 }] },
    });
    await stock.receive(id, { ...part, version: 1, cancel: true });
    await expect(stock.receive(id, { ...part, version: 1 })).rejects.toThrow();
    await shop.cash(id, {
      kind: 'payment',
      sequence: 2,
      bill: 1,
      label: '#1 Trigal',
      cents: 200,
    });
    expect(await shop.dashboard(id)).toMatchObject({
      cash: { balance: -350, bills: [{ remaining: 250 }] },
      stock: { supplies: [{ cancelled: true, received: 2 }] },
    });
    await stock.supply(id, { ...order, number: 2, version: 1, packs: 2 });
    await stock.receive(id, { ...part, number: 2, version: 1, paid: 600 });
    expect(await shop.dashboard(id)).toMatchObject({
      cash: { balance: -950, bills: [{ remaining: 250 }] },
      stock: {
        supplies: [
          { received: 2, cancelled: false },
          { received: 2, cancelled: true },
        ],
      },
    });
  });

  it('ordena lotes por caducidad y protege el mínimo de cada oferta', async () => {
    const { id, item } = await supplierShop();
    const other = await supplierShop();
    const offer = (await shop.offer(id, { ...item, unit: 'u' })).id;
    const limit = { offer, minimum: 400, previous: 0 };
    await expect(stock.minimum(other.id, limit)).rejects.toThrow();
    await expect(
      stock.minimum(id, { ...limit, minimum: 401 }),
    ).rejects.toThrow();
    await stock.minimum(id, limit);
    await expect(stock.minimum(id, limit)).rejects.toThrow();
    const buy = { offer, version: 0, cents: 250, packs: 1 };
    await expect(
      stock.purchase(id, { ...buy, expiry: '2027-02-29' }),
    ).rejects.toThrow();
    await stock.purchase(id, buy);
    await stock.purchase(id, { ...buy, version: 1, expiry: '2090-01-05' });
    await stock.supply(id, {
      offer,
      version: 2,
      expected: '2090-01-01',
      number: 1,
      packs: 1,
    });
    await stock.receive(id, {
      version: 2,
      number: 1,
      cancel: false,
      paid: 0,
      due: '2090-01-01',
      packs: 1,
      cents: 100,
      expiry: '2089-12-31',
    });
    expect(await shop.dashboard(id)).toMatchObject({
      offers: [{ minimum: 400 }],
      stock: {
        lots: [
          { expiry: '2089-12-31' },
          { expiry: '2090-01-05' },
          { expiry: null },
        ],
      },
    });
  });
  async function resale() {
    const { id, item } = await supplierShop();
    const offer = (
      await shop.offer(id, {
        ...item,
        name: 'Camiseta',
        unit: 'u',
        size: 1,
        cents: 500,
      })
    ).id;
    const details = {
      name: 'Camiseta azul',
      portions: 1,
      price: 800,
      packaging: 0,
      stockOffer: offer,
    };
    const product = (await shop.product(id, details)).id;
    const line = { product, price: 800, source: 'stock' as const, quantity: 3 };
    const sale = {
      items: [line],
      method: 'cash' as const,
      version: 1,
      confirm: false,
    };
    return { id, offer, details, product, line, sale };
  }
  it('vende tres de veinte camisetas y conserva el costo real sin descontar al simular', async () => {
    const { id, offer, details, product, line, sale } = await resale();
    expect(
      await stock.purchase(id, { version: 0, offer, packs: 20, cents: 10000 }),
    ).toEqual({
      version: 1,
      received: [{ offer, units: 20, cents: 10000 }],
    });
    await expect(stock.counterCart(id, sale)).resolves.toMatchObject({
      sale: 2400,
      cost: 1500,
      profit: 900,
      items: [{ remaining: 17 }],
    });
    expect(await shop.dashboard(id)).toMatchObject({
      stock: { version: 1, lots: [{ remaining: 2000, value: 10000 }] },
      products: [{ stockOffer: offer }],
    });
    await expect(
      stock.counterCart(id, {
        ...sale,
        items: [{ ...line, source: 'external', unitCost: 1 }],
      }),
    ).rejects.toThrow('inventario');
    await expect(
      stock.counterCart(id, { ...sale, confirm: true, expectedCost: 1499 }),
    ).rejects.toThrow('costo');
    await stock.counterCart(id, { ...sale, confirm: true, expectedCost: 1500 });
    expect(await shop.dashboard(id)).toMatchObject({
      stock: {
        version: 2,
        lots: [{ remaining: 1700, value: 8500 }],
        usage: { [offer]: 300 },
        events: [{ detail: { units: 3, offer } }, {}],
      },
      orders: [{ quantity: 3, production: { result: { profit: 900 } } }],
    });
    await expect(
      shop.product(id, {
        ...details,
        previous: product,
        stockOffer: undefined,
      }),
    ).rejects.toThrow('inventario');
    await shop.product(id, { ...details, previous: product, stockOffer: null });
    await expect(
      stock.counterCart(id, { ...sale, version: 2 }),
    ).rejects.toThrow('producto cambió');
  });
  it('comparte lotes entre productos, prioriza el vencimiento y excluye caducados en la reventa', async () => {
    const { id, offer, details, line, sale } = await resale();
    await stock.purchase(id, { version: 0, offer, packs: 2, cents: 1001 });
    await stock.purchase(id, {
      version: 1,
      offer,
      packs: 1,
      cents: 300,
      expiry: '2080-12-11',
    });
    await stock.purchase(id, {
      version: 2,
      offer,
      packs: 1,
      cents: 1,
      expiry: '2020-01-01',
    });
    const other = await shop.product(id, {
      ...details,
      name: 'Segunda',
      packaging: 10,
    });
    const items = [
      { ...line, quantity: 1 },
      { ...line, quantity: 2, product: other.id },
    ];
    await expect(
      stock.counterCart(id, { ...sale, version: 3, items: [line, items[1]] }),
    ).rejects.toThrow('unidades');
    await expect(
      stock.counterCart(id, {
        ...sale,
        version: 3,
        items,
        confirm: true,
        expectedCost: 1321,
      }),
    ).resolves.toMatchObject({
      cost: 1321,
      items: [{ cost: 300 }, { cost: 1021 }],
    });
    await expect(
      stock.counterCart(id, { ...sale, version: 5 }),
    ).rejects.toThrow('unidades');
    expect(await shop.dashboard(id)).toMatchObject({
      stock: { lots: [{ remaining: 100, value: 1 }] },
    });
  });
  it('impide vincular otros negocios, peso o recetas y solo entrega la última unidad una vez', async () => {
    const { id, offer, details, line, sale } = await resale();
    const other = await supplierShop();
    await expect(shop.product(other.id, details)).rejects.toThrow('unidades');
    await expect(
      shop.product(id, {
        ...details,
        stockOffer: (await shop.offer(id, other.item)).id,
      }),
    ).rejects.toThrow('unidades');
    await expect(
      shop.product(id, { ...details, recipe: randomUUID() }),
    ).rejects.toThrow('unidades');
    await stock.purchase(id, { version: 0, offer, packs: 1, cents: 500 });
    const save = {
      ...sale,
      items: [{ ...line, quantity: 1 }],
      confirm: true,
      expectedCost: 500,
    };
    const results = await Promise.allSettled([
      stock.counterCart(id, save),
      stock.counterCart(id, save),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await shop.dashboard(id)).toMatchObject({
      stock: { version: 2, lots: [] },
      orders: [{ sale: 800 }],
    });
  });
});
