import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import sharp from 'sharp';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';
import { CatalogService } from '../src/businesses/catalog.service';
import { OrdersService } from '../src/businesses/orders.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb('Catálogo local con PostgreSQL', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const shop = new BusinessesService(db);
  const catalog = new CatalogService(db);
  const orders = new OrdersService(db);
  const owners = [randomUUID(), randomUUID()];
  const [a, b] = owners;
  const prior = process.env.SOMA_LOCAL_CATALOG;
  beforeAll(async () => {
    process.env.SOMA_LOCAL_CATALOG = '1';
    for (const id of owners) {
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Prueba','Web',$2,$3,'!')",
        [
          id,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          id + '@example.invalid',
        ],
      );
      await shop.create(id, 'Casa Miel');
    }
  });
  afterAll(async () => {
    if (prior === undefined) delete process.env.SOMA_LOCAL_CATALOG;
    else process.env.SOMA_LOCAL_CATALOG = prior;
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
    await pool.end();
  });
  it('selecciona versiones, mantiene privados los costos y solo agenda tras la confirmación', async () => {
    const ingredient = await shop.offer(a, {
      name: 'Harina',
      supplier: 'Privado',
      size: 1000,
      cents: 300,
      unit: 'g',
    });
    const recipe = await shop.recipe(a, {
      name: 'Masa',
      portions: 10,
      active: 20,
      waiting: 10,
      hourly: 600,
      extras: 0,
      steps: 'instrucciones privadas',
      ingredients: [{ offer: ingredient.id, quantity: 500 }],
    });
    const photo = (
      await sharp({
        create: { width: 10, height: 10, channels: 3, background: 'red' },
      })
        .jpeg()
        .toBuffer()
    ).toString('base64');
    const item = {
      name: 'Pan',
      recipe: recipe.id,
      portions: 1,
      price: 150,
      packaging: 10,
      photo,
    };
    const product = await shop.product(a, item);
    const next = await shop.product(a, {
      ...item,
      previous: product.id,
      price: 180,
    });
    const settings = {
      version: 0,
      enabled: true,
      intro: 'Por encargo',
      theme: 'miel' as const,
      products: [product.id],
    };
    await expect(catalog.save(b, settings)).rejects.toThrow();
    await expect(
      catalog.save(a, { ...settings, products: [product.id, next.id] }),
    ).rejects.toThrow();
    const saved = await catalog.save(a, settings);
    await expect(catalog.save(a, settings)).rejects.toThrow('cambió');
    expect(await catalog.storefront(saved.code)).toEqual({
      name: 'Casa Miel',
      intro: 'Por encargo',
      version: 1,
      theme: 'miel',
      logo: '',
      accent: '',
      closed: [],
      items: [
        {
          category: '',
          name: 'Pan',
          id: product.id,
          price: 150,
          pictured: true,
        },
      ],
    });
    expect(await catalog.photo(saved.code, product.id)).toBeInstanceOf(Buffer);
    await expect(catalog.photo(saved.code, next.id)).rejects.toThrow();
    const id = randomUUID();
    const form = {
      id,
      version: 1,
      quantity: 10,
      product: product.id,
      name: 'Sol',
      phone: '0990000000',
      delivery: '2090-01-10T12:00',
      notes: 'Caja',
    };
    await expect(
      catalog.submit(saved.code, { ...form, product: next.id }),
    ).rejects.toThrow();
    await expect(
      catalog.submit(saved.code, { ...form, delivery: '2090-02-30T12:00' }),
    ).rejects.toThrow();
    await Promise.all([
      catalog.submit(saved.code, form),
      catalog.submit(saved.code, form),
    ]);
    await expect(
      catalog.submit(saved.code, { ...form, quantity: 11 }),
    ).rejects.toThrow();
    expect((await catalog.settings(a)).requests).toHaveLength(1);
    expect((await catalog.settings(b)).requests).toHaveLength(0);
    const review = { id, action: 'quote' as const };
    await expect(catalog.review(b, review)).rejects.toThrow();
    const changed = await catalog.save(a, {
      ...settings,
      products: [next.id],
      version: 1,
    });
    await expect(
      catalog.submit(saved.code, { ...form, id: randomUUID() }),
    ).rejects.toThrow();
    await catalog.save(a, {
      ...settings,
      enabled: false,
      version: changed.version,
    });
    await expect(catalog.storefront(saved.code)).rejects.toThrow();
    await expect(catalog.photo(saved.code, product.id)).rejects.toThrow();
    await expect(
      catalog.submit(saved.code, { ...form, version: 3 }),
    ).rejects.toThrow();
    const [q, repeated] = await Promise.all([
      catalog.review(a, review),
      catalog.review(a, review),
    ]);
    expect(q).toEqual(repeated);
    if (!('id' in q)) throw Error('Falta cotización');
    expect(q.snapshot).toMatchObject({ sale: 1500, cost: 450, minutes: 30 });
    const panel = await shop.dashboard(a);
    expect(panel).toMatchObject({
      orders: [],
      customers: [],
      stock: { version: 0 },
    });
    const customer = await orders.customer(a, {
      name: form.name,
      phone: form.phone,
    });
    await orders.order(a, {
      quote: q.id,
      customer: customer.id,
      delivery: form.delivery,
      buffer: 0,
      notes: form.notes,
    });
    expect((await catalog.settings(a)).requests).toHaveLength(0);
    await expect(catalog.review(a, review)).rejects.toThrow();
    const extra = await shop.product(a, {
      ...item,
      name: 'Pan dulce',
      price: 220,
    });
    const updated = {
      ...settings,
      version: 3,
      products: [product.id, extra.id],
      accent: '#283C70',
      logo: photo,
      categories: [{ product: extra.id, label: 'Dulces' }],
      closed: ['2090-01-11'],
    };
    await expect(
      catalog.save(a, { ...updated, closed: ['2090-02-30'] }),
    ).rejects.toThrow();
    await expect(
      catalog.save(a, { ...updated, logo: 'AAAA' }),
    ).rejects.toThrow();
    await catalog.save(a, updated);
    const visible = await catalog.storefront(saved.code);
    expect(visible).toMatchObject({
      accent: '#283C70',
      closed: ['2090-01-11'],
      items: [{ category: '' }, { category: 'Dulces' }],
    });
    const cart = {
      ...form,
      version: 4,
      id: randomUUID(),
      delivery: '2090-01-11T13:00',
      items: [
        { product: product.id, quantity: 3 },
        { product: extra.id, quantity: 2 },
      ],
    };
    await expect(catalog.cart(saved.code, cart)).rejects.toThrow('fecha');
    await expect(catalog.submit(saved.code, cart)).rejects.toThrow();
    cart.delivery = '2090-01-12T13:00';
    await expect(
      catalog.cart(saved.code, {
        ...cart,
        items: [cart.items[0], { product: next.id, quantity: 1 }],
      }),
    ).rejects.toThrow();
    expect((await catalog.settings(a)).requests).toHaveLength(0);
    const [first, retry] = await Promise.all([
      catalog.cart(saved.code, cart),
      catalog.cart(saved.code, cart),
    ]);
    expect(first).toEqual(retry);
    await expect(
      catalog.cart(saved.code, { ...cart, items: [cart.items[0]] }),
    ).rejects.toThrow();
    await expect(catalog.track(randomUUID(), first.tracking)).rejects.toThrow();
    const open = await catalog.settings(a);
    expect(open.requests).toHaveLength(2);
    const lines = open.requests as { id: string; product: string }[];
    const order = await catalog.review(a, {
      id: lines.find((x) => x.product === product.id)!.id,
      action: 'quote',
    });
    if (!('id' in order)) throw Error('Sin cotización');
    await orders.order(a, {
      quote: order.id,
      customer: customer.id,
      delivery: cart.delivery,
      buffer: 0,
      notes: '',
    });
    await catalog.review(a, {
      id: lines.find((x) => x.product === extra.id)!.id,
      action: 'archive',
    });
    await catalog.save(a, { ...updated, enabled: false, version: 4 });
    expect(await catalog.track(saved.code, first.tracking)).toEqual({
      items: [
        {
          name: 'Pan',
          quantity: 3,
          price: 150,
          status: 'confirmed',
          delivery: cart.delivery,
        },
        {
          name: 'Pan dulce',
          quantity: 2,
          price: 220,
          status: 'declined',
          delivery: cart.delivery,
        },
      ],
    });
    delete process.env.SOMA_LOCAL_CATALOG;
    await expect(catalog.storefront(saved.code)).rejects.toThrow();
  });
});
