import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';
import { cashBook } from '../src/businesses/cash';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import sharp from 'sharp';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';
import { CatalogService } from '../src/businesses/catalog.service';
import { SalesService } from '../src/businesses/sales.service';
import { InventoryService } from '../src/businesses/inventory.service';
import { OrdersService, agenda } from '../src/businesses/orders.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb('Catálogo local con PostgreSQL', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const shop = new BusinessesService(db);
  async function requireShop(owner: string) {
    const summary = await shop.summary(owner);
    if (!summary) throw new Error('Falta el negocio de prueba del catálogo.');
    return summary;
  }
  const catalog = new CatalogService(db);
  const orders = new OrdersService(db);
  const owners = [randomUUID(), randomUUID(), randomUUID()];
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
  it('separa caja, crédito y resultado, incluso al reintentar y competir dos abonos', async () => {
    const id = (await requireShop(b)).id;
    const cash = (
      kind: import('../src/businesses/dto/cash.dto').CashDto['kind'],
      sequence: number,
      cents: number,
      extra = {},
    ) => shop.cash(b, { label: 'Luz', kind, sequence, cents, ...extra });
    await cash('deposit', 1, 1000);
    await cash('expense', 2, 100);
    await cash('bill', 3, 500, { due: '2027-01-01' });
    expect((await cashBook(pool, id)).balance).toBe(900);
    const pay = () => cash('payment', 4, 300, { bill: 3 });
    await Promise.all([pay(), pay()]);
    await expect(cash('payment', 5, 201, { bill: 3 })).rejects.toThrow();
    const race = await Promise.allSettled([
      cash('payment', 5, 100, { bill: 3 }),
      cash('payment', 5, 200, { bill: 3 }),
    ]);
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const book = await cashBook(pool, id);
    expect(book.balance - (book.bills[0]?.remaining ?? 0)).toBe(400);
    await expect(cash('withdrawal', 6, 1000)).rejects.toThrow();
    await cash('withdrawal', 6, 100);
    expect(
      (await cashBook(pool, (await requireShop(a)).id)).entries,
    ).toHaveLength(0);
    await expect(
      cash('close', 7, 0, { label: book.today.slice(0, 7) }),
    ).rejects.toThrow();
    await pool.query(
      "UPDATE business_cash SET day='2020-01-01' WHERE business_id=$1",
      [id],
    );
    await cash('close', 7, 0, { label: '2020-01' });
    await expect(cash('close', 8, 0, { label: '2020-01' })).rejects.toThrow();
    expect((await cashBook(pool, id)).entries[6].snapshot).toMatchObject({
      expenses: 600,
      profit: -600,
      incoming: 1000,
      closing: book.balance - 100,
    });
  });
  afterAll(async () => {
    if (prior === undefined) delete process.env.SOMA_LOCAL_CATALOG;
    else process.env.SOMA_LOCAL_CATALOG = prior;
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
    await pool.end();
  });
  it('cotiza las variantes con sus propias recetas y conserva los precios solicitados', async () => {
    const owner = owners[2];
    const flour = await shop.offer(owner, {
      name: 'Harina',
      supplier: 'Molino',
      size: 1000,
      cents: 300,
      unit: 'g',
    });
    async function variant(
      name: string,
      portions: number,
      quantity: number,
      price: number,
    ) {
      const recipe = await shop.recipe(owner, {
        name,
        portions,
        active: 20,
        waiting: 10,
        hourly: 600,
        extras: 0,
        steps: '',
        ingredients: [{ offer: flour.id, quantity }],
      });
      return shop.product(owner, {
        name,
        recipe: recipe.id,
        portions,
        price,
        packaging: portions * 5,
      });
    }
    const small = await variant('Caja de 6', 6, 500, 950);
    const big = await variant('Caja de 12', 12, 1000, 1750);
    const products = [small.id, big.id];
    const settings = {
      enabled: true,
      intro: '',
      theme: 'miel' as const,
      products,
      listings: products.map((product) => ({
        product,
        description: '',
        hiddenPhoto: false,
        variantGroup: 'Brownies',
      })),
    };
    const mark = await sharp({
      create: { width: 160, height: 90, channels: 4, background: 'blue' },
    })
      .webp()
      .toBuffer();
    const { code, version, logo } = await catalog.save(owner, {
      ...settings,
      version: 0,
      logo: mark.toString('base64'),
    });
    expect(await sharp(Buffer.from(logo!, 'base64')).metadata()).toMatchObject({
      width: 160,
      height: 90,
      format: 'webp',
    });
    const submitted = await catalog.cart(code, {
      version,
      id: randomUUID(),
      name: 'Sol',
      phone: '0990000000',
      delivery: '2090-01-10T12:00',
      notes: '',
      expectedTotal: 2700,
      items: products.map((product) => ({ product, quantity: 1 })),
    });
    await catalog.save(owner, {
      ...settings,
      version,
      listings: settings.listings.map((line) => ({
        ...line,
        variantGroup: 'Nuevo grupo',
        price: 2000,
      })),
    });
    const inbox = await catalog.settings(owner);
    const requests = inbox.requests as { id: string; product: string }[];
    expect(requests).toHaveLength(2);
    for (const request of requests) {
      const quote = await catalog.review(owner, {
        id: request.id,
        action: 'quote',
      });
      if (!('id' in quote)) throw Error('Falta la cotización web');
      expect(quote.snapshot).toMatchObject({
        product: {
          name:
            request.product === small.id
              ? 'Brownies · Caja de 6'
              : 'Brownies · Caja de 12',
        },
      });
      const { id: customer } = await orders.customer(owner, {
        name: 'Bea',
        phone: '',
      });
      const booking = {
        quote: quote.id,
        customer,
        delivery: '2090-01-12T13:00',
        buffer: 0,
        notes: '',
      };
      await expect(orders.order(owner, booking)).rejects.toThrow('bandeja');
      await expect(
        orders.order(owner, { ...booking, inquiry: randomUUID() }),
      ).rejects.toThrow('bandeja');
      if (request.product === small.id) {
        await catalog.review(owner, { id: request.id, action: 'archive' });
        await expect(
          orders.order(owner, { ...booking, inquiry: request.id }),
        ).rejects.toThrow('bandeja');
        await orders.order(owner, booking);
        const tracked = await catalog.track(code, submitted.tracking);
        expect(
          tracked.items.find((i) => i.name === 'Brownies · Caja de 6'),
        ).toMatchObject({
          status: 'declined',
          delivery: '2090-01-10T12:00',
          discount: 0,
        });
      }
      expect(quote).toMatchObject({
        snapshot:
          request.product === small.id
            ? { sale: 950, cost: 380 }
            : { sale: 1750, cost: 560 },
      });
    }
    const promo = {
      campaign: {
        kind: 'auto' as const,
        percent: 20,
        margin: 20,
        code: '',
        start: '2020-01-01',
        end: '2090-01-01',
        products: [small.id],
      },
      listings: settings.listings,
    };
    expect(await catalog.inspect(owner, promo)).toMatchObject([
      { sale: 760, cost: 380, valid: true },
    ]);
    await shop.offer(owner, {
      name: 'Harina',
      supplier: 'Molino',
      unit: 'g',
      size: 1000,
      cents: 1200,
    });
    expect(await catalog.inspect(owner, promo)).toMatchObject([
      { sale: 760, cost: 830, valid: false },
    ]);
    const panel = await shop.dashboard(owner);
    if (!panel.shop) throw Error('Falta negocio');
    expect(
      panel.quotes.find((q) => q.snapshot.recipe.name === 'Caja de 6')
        ?.snapshot,
    ).toMatchObject({ cost: 380, sale: 950 });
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
    const slug = 'miel-' + randomUUID().slice(0, 8);
    const saved = await catalog.save(a, { ...settings, slug });
    expect((await catalog.byAddress(slug)).code).toBe(saved.code);
    await expect(
      catalog.save(b, { ...settings, enabled: false, products: [], slug }),
    ).rejects.toThrow('en uso');
    expect((await catalog.settings(b)).catalog).toBeFalsy();
    await expect(catalog.save(a, settings)).rejects.toThrow('cambió');
    expect(await catalog.storefront(saved.code)).toEqual({
      name: 'Casa Miel',
      profile: {},
      intro: 'Por encargo',
      version: 1,
      theme: 'miel',
      logo: '',
      accent: '',
      closed: [],
      items: [
        {
          category: '',
          description: '',
          name: 'Pan',
          id: product.id,
          price: 150,
          pictured: true,
          gallery: [],
          variantGroup: '',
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
      slug: slug + '-nuevo',
      version: 1,
    });
    await expect(
      catalog.submit(saved.code, { ...form, id: randomUUID() }),
    ).rejects.toThrow();
    expect((await catalog.byAddress(slug)).code).toBe(saved.code);
    expect((await catalog.byAddress(slug + '-nuevo')).code).toBe(saved.code);
    await catalog.save(a, {
      ...settings,
      enabled: false,
      version: changed.version,
    });
    await expect(catalog.byAddress(slug)).rejects.toThrow();
    await expect(catalog.byAddress(slug + '-nuevo')).rejects.toThrow();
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
      inquiry: id,
      quote: q.id,
      customer: customer.id,
      delivery: form.delivery,
      buffer: 0,
      notes: form.notes,
    });
    expect((await catalog.settings(a)).requests).toHaveLength(0);
    await expect(catalog.review(a, review)).rejects.toThrow();
    await expect(catalog.review(a, { id, action: 'archive' })).rejects.toThrow(
      'pedido',
    );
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
    const wideLogo = await sharp({
      create: {
        width: 640,
        height: 160,
        channels: 4,
        background: { r: 90, g: 40, b: 20, alpha: 0.4 },
      },
    })
      .png()
      .toBuffer();
    const variants = [product.id, extra.id].map((product) => ({
      product,
      description: '',
      hiddenPhoto: false,
      variantGroup: '  Panes   de casa ',
    }));
    const duplicate = await shop.product(a, { ...item, name: 'PAN' });
    await expect(
      catalog.save(a, {
        ...updated,
        products: [product.id, duplicate.id],
        categories: [],
        listings: [variants[0], { ...variants[1], product: duplicate.id }],
      }),
    ).rejects.toThrow('nombre distinto');
    const branded = await catalog.save(a, {
      listings: variants,
      ...updated,
      logo: wideLogo.toString('base64'),
    });
    expect(
      await sharp(Buffer.from(branded.logo ?? '', 'base64')).metadata(),
    ).toMatchObject({ format: 'webp', width: 384, height: 96, hasAlpha: true });
    expect((await catalog.settings(b)).catalog?.logo).not.toBe(branded.logo);
    const identity = {
      name: 'Mi obrador',
      theme: 'cocoa',
      revision: 0,
      action: 'catalog',
      catalogVersion: branded.version,
    };
    await expect(shop.identity(b, identity)).rejects.toThrow('catálogo');
    await expect(
      shop.identity(a, { ...identity, action: 'upload', logo: 'AAAA' }),
    ).rejects.toThrow('PNG');
    const mark = await shop.identity(a, identity);
    expect(
      await sharp(Buffer.from(mark.logo!, 'base64')).metadata(),
    ).toMatchObject({ width: 160, height: 40, format: 'webp', hasAlpha: true });
    await expect(shop.identity(a, identity)).rejects.toThrow('panel cambió');
    const dashboard = await shop.dashboard(a);
    if (!dashboard.shop) throw new Error('Falta el panel del negocio.');
    expect(dashboard.identity).toEqual(mark);
    const subscriptions = new SubscriptionsService(db);
    expect((await subscriptions.mine(a)).identity).toEqual(mark);
    expect((await subscriptions.mine(b)).identity).toBeNull();
    const keep = await shop.identity(a, {
      ...identity,
      revision: 1,
      action: 'keep',
      theme: 'berry',
    });
    expect(keep.logo).toBe(mark.logo);
    expect(
      (await shop.identity(a, { ...identity, revision: 2, action: 'remove' }))
        .logo,
    ).toBeNull();
    expect(
      (
        await shop.identity(a, {
          ...identity,
          revision: 3,
          action: 'upload',
          logo: wideLogo.toString('base64'),
        })
      ).logo,
    ).toBeTruthy();
    expect((await catalog.settings(a)).catalog?.logo).toBe(branded.logo);
    expect((await requireShop(a)).name).toBe('Casa Miel');
    const visible = await catalog.storefront(saved.code);
    expect(visible).toMatchObject({
      accent: '#283C70',
      closed: ['2090-01-11'],
      items: [
        { category: '', variantGroup: 'Panes de casa', price: 150 },
        { category: 'Dulces', variantGroup: 'Panes de casa', price: 220 },
      ],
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
    const custom = {
      ...cart,
      items: [
        { ...cart.items[0], instruction: 'Letras doradas' },
        cart.items[1],
      ],
    };
    const [first, retry] = await Promise.all([
      catalog.cart(saved.code, custom),
      catalog.cart(saved.code, custom),
    ]);
    await expect(catalog.cart(saved.code, cart)).rejects.toThrow('otros datos');
    expect((await catalog.settings(a)).requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          product: product.id,
          notes: 'Letras doradas\nCaja',
        }),
        expect.objectContaining({ product: extra.id, notes: 'Caja' }),
      ]),
    );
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
    const webBooking = {
      inquiry: lines.find((x) => x.product === product.id)!.id,
      quote: order.id,
      customer: customer.id,
      delivery: cart.delivery,
      buffer: 0,
      notes: '',
    };
    const blocked = '2090-01-11T13:00';
    await expect(
      orders.order(a, { ...webBooking, delivery: blocked }),
    ).rejects.toThrow('bloqueada');
    await orders.order(a, webBooking);
    await expect(
      orders.move(a, {
        quote: order.id,
        delivery: blocked,
        previous: cart.delivery,
        previousBuffer: 0,
        buffer: 0,
      }),
    ).rejects.toThrow('bloqueada');
    expect(
      (await catalog.track(saved.code, first.tracking)).items.find(
        (x) => x.status === 'confirmed',
      )?.delivery,
    ).toBe(cart.delivery);
    await catalog.review(a, {
      id: lines.find((x) => x.product === extra.id)!.id,
      action: 'archive',
    });
    const sales = new SalesService(db, catalog);
    const group = { ...cart, id: randomUUID(), delivery: '2090-01-14T13:00' };
    const baseline = await catalog.stats(a, 30);
    const link = await catalog.cart(saved.code, group);
    await expect(sales.preview(b, group.id)).rejects.toThrow();
    const { lines: quotes } = await sales.preview(a, group.id);
    const advance = {
      cents: 301,
      method: 'transfer' as const,
      reference: 'recibo 1',
      proof: photo,
    };
    const book = {
      cart: group.id,
      quotes: quotes.map((q) => q.id),
      delivery: group.delivery,
      customer: 'new',
      discount: 51,
      advance,
      buffer: 15,
    };
    await expect(
      sales.book(a, { ...book, delivery: form.delivery, buffer: 0 }),
    ).rejects.toThrow('cruza');
    await expect(
      sales.book(a, { ...book, advance: { ...advance, cents: 840 } }),
    ).rejects.toThrow('saldo');
    const business = (await requireShop(a)).id;
    expect((await agenda(db, business)).customers).toHaveLength(1);
    const attempts = await Promise.allSettled([
      sales.book(a, book),
      sales.book(a, book),
    ]);
    expect(attempts.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const info = await agenda(db, business);
    const products = info.orders
      .filter((o) => book.quotes.includes(o.quote))
      .sort((x, y) => x.starts.localeCompare(y.starts));
    expect(products.map((p) => p.starts)).toEqual([
      '2090-01-14T11:45',
      '2090-01-14T12:15',
    ]);
    expect(products.reduce((n, p) => n + p.sale, 0)).toBe(839);
    expect(products.reduce((n, p) => n + p.entries[0].cents, 0)).toBe(301);
    expect(info.salePayments).toHaveLength(1);
    const agreement = {
      id: group.id,
      grouped: true,
      balance: 538,
      previous: '',
      day: '2090-01-25',
    };
    await expect(
      orders.setPaymentDue(a, {
        ...agreement,
        id: book.quotes[0],
        grouped: false,
      }),
    ).rejects.toThrow('Pedido');
    await orders.setPaymentDue(a, agreement);
    expect(
      (await agenda(db, business)).orders
        .filter((o) => o.cart === group.id)
        .map((o) => o.paymentDue),
    ).toEqual([agreement.day, agreement.day]);
    const ref = { cart: group.id, sequence: 1 };
    await expect(sales.receipt(b, ref)).rejects.toThrow();
    expect((await sales.receipt(a, ref)).photo).toBeTruthy();
    expect(
      (await sales.payment(a, { ...ref, payment: advance })).repeated,
    ).toBe(true);
    await expect(
      orders.collection(a, {
        quote: book.quotes[0],
        cents: 1,
        method: 'cash',
        sequence: 2,
      }),
    ).rejects.toThrow('venta completa');
    await expect(
      orders.move(a, {
        quote: book.quotes[0],
        previous: book.delivery,
        delivery: '2090-01-16T11:00',
        previousBuffer: 45,
        buffer: 0,
      }),
    ).rejects.toThrow();
    const delivery = {
      cart: group.id,
      status: 'delivered' as const,
      payments: 1,
    };
    await expect(sales.status(a, delivery)).rejects.toThrow('preparar');
    await expect(
      sales.status(a, { ...delivery, status: 'cancelled' }),
    ).rejects.toThrow('devuelve');
    const payment = {
      ...ref,
      sequence: 2,
      payment: { cents: 538, method: 'cash' as const, reference: '' },
    };
    await expect(
      sales.payment(a, {
        ...payment,
        payment: { ...payment.payment, cents: -100, commercial: true },
      }),
    ).rejects.toThrow();
    const concurrent = await Promise.all([
      sales.payment(a, payment),
      sales.payment(a, payment),
    ]);
    expect(concurrent.filter((r) => !r.repeated)).toHaveLength(1);
    await expect(
      sales.payment(a, {
        ...payment,
        payment: { ...payment.payment, cents: 1 },
      }),
    ).rejects.toThrow();
    await expect(
      sales.payment(a, {
        ...payment,
        sequence: 3,
        payment: {
          ...payment.payment,
          method: 'transfer',
          cents: -302,
          correction: true,
        },
      }),
    ).rejects.toThrow('medio de pago');
    await sales.payment(a, {
      ...payment,
      sequence: 3,
      payment: { ...payment.payment, cents: -1, correction: false },
    });
    expect((await agenda(db, business)).salePayments).toContainEqual(
      expect.objectContaining({
        cart: payment.cart,
        sequence: 3,
        correction: false,
      }),
    );
    const stock = new InventoryService(db);
    await stock.purchase(a, {
      offer: ingredient.id,
      packs: 1,
      cents: 300,
      version: 0,
    });
    let version = 1;
    for (const p of products) {
      const run = await stock.start(a, {
        quote: p.quote,
        version: version++,
        reuse: [],
        uses: [{ recipe: recipe.id, offer: ingredient.id, amount: 50000 }],
      });
      expect(run.sale).toBe(p.sale);
      await stock.finish(a, {
        quote: p.quote,
        version: version++,
        packaging: 10 * p.quantity,
        confirm: true,
        yields: [
          { recipe: recipe.id, active: 20, produced: 10, extras: 0, keep: 0 },
        ],
      });
    }
    await expect(sales.status(a, delivery)).rejects.toThrow('cobros');
    await sales.status(a, { ...delivery, payments: 3 });
    expect(
      (await catalog.track(saved.code, link.tracking)).items.every(
        (p) => p.status === 'delivered',
      ),
    ).toBe(true);
    const month = (
      await pool.query<{ month: string }>(
        "SELECT to_char(now() AT TIME ZONE 'America/Guayaquil','YYYY-MM') AS month",
      )
    ).rows[0].month;
    expect(await shop.insights(a, month)).toMatchObject({
      sales: 839,
      collected: 839,
      refunds: 1,
      profit: 89,
    });
    expect((await cashBook(pool, business)).balance).toBe(839 - 1 - 300);
    // Una entrega parcial previa no puede entrar dos veces en la venta.
    expect(await catalog.stats(a, 30)).toMatchObject({
      requests: baseline.requests + 1,
      confirmed: baseline.confirmed + 1,
      amount: baseline.amount + 839,
    });
    const compensation = {
      ...payment,
      sequence: 4,
      payment: { ...payment.payment, cents: -200, commercial: true },
    };
    await sales.payment(a, compensation);
    expect((await sales.payment(a, compensation)).repeated).toBe(true);
    const adjusted = (await agenda(db, business)).orders.filter(
      (l) => l.cart === group.id,
    );
    expect(adjusted.reduce((sum, l) => sum + l.sale, 0)).toBe(639);
    await expect(
      sales.payment(a, {
        ...payment,
        sequence: 5,
        payment: { ...payment.payment, cents: 2 },
      }),
    ).rejects.toThrow();
    const partial = {
      ...group,
      id: randomUUID(),
      delivery: '2090-01-16T13:00',
    };
    await catalog.cart(saved.code, partial);
    const original = await sales.preview(a, partial.id);
    await orders.order(a, {
      inquiry: (
        (await catalog.settings(a)).requests as { id: string; quote: string }[]
      ).find((x) => x.quote === original.lines[0].id)!.id,
      quote: original.lines[0].id,
      customer: customer.id,
      delivery: partial.delivery,
      buffer: 0,
      notes: '',
    });
    const rest = await sales.preview(a, partial.id);
    expect(rest.lines).toHaveLength(1);
    const last = {
      ...book,
      cart: partial.id,
      customer: customer.id,
      delivery: partial.delivery,
      buffer: 30,
      discount: 0,
      advance: { ...advance, cents: 1 },
      quotes: rest.lines.map((l) => l.id),
    };
    await expect(
      sales.book(a, { ...last, quotes: original.lines.map((l) => l.id) }),
    ).rejects.toThrow('cambiaron');
    await sales.book(a, last);
    await sales.payment(a, {
      cart: partial.id,
      sequence: 2,
      payment: { ...payment.payment, cents: -1 },
    });
    await expect(
      sales.status(a, {
        cart: partial.id,
        payments: 2,
        status: 'cancelled',
        previousStatuses: ['preparing'],
      }),
    ).rejects.toThrow('producción');
    await sales.status(a, {
      previousStatuses: ['confirmed'],
      cart: partial.id,
      payments: 2,
      status: 'cancelled',
    });
    const after = await agenda(db, business);
    expect(
      after.orders.find((l) => l.quote === original.lines[0].id)?.status,
    ).toBe('confirmed');
    expect(after.orders.find((l) => l.quote === rest.lines[0].id)?.status).toBe(
      'cancelled',
    );
    const retained = after.orders.find(
      (l) => l.quote === original.lines[0].id,
    )!;
    expect(await catalog.stats(a, 30)).toMatchObject({
      requests: baseline.requests + 2,
      confirmed: baseline.confirmed + 2,
      amount: baseline.amount + 839 + retained.sale,
    });
    let catalogVersion = 4;
    for (const theme of [
      'bosque',
      'ebano',
      'lino',
      'brasa',
      'estudio',
      'costa',
      'tinta',
    ] as const) {
      await catalog.save(a, { ...updated, theme, version: catalogVersion++ });
      expect(await catalog.storefront(saved.code)).toMatchObject({
        theme,
        version: catalogVersion,
      });
    }
    const banner = await catalog.image(a, photo);
    const foreign = await catalog.image(b, photo);
    for (let i = 0; i < 13; i++)
      await catalog.image(b, photo, 'promo', 'Serie ' + i);
    const firstPage = await catalog.media(b, {
      action: 'list',
      filter: 'promo',
    });
    expect(firstPage).toMatchObject({ total: 13 });
    if (!('items' in firstPage)) throw Error();
    expect(firstPage.items).toHaveLength(12);
    expect(
      await catalog.media(b, { action: 'list', filter: 'promo', offset: 12 }),
    ).toMatchObject({ items: [{ title: 'Serie 0' }] });
    await catalog.media(a, { action: 'import-logo' });
    expect(
      await catalog.media(a, { action: 'list', filter: 'logo' }),
    ).toMatchObject({ total: 1 });
    const asset = await catalog.image(
      a,
      wideLogo.toString('base64'),
      'logo',
      'Casa Sol',
    );
    const temp = await catalog.image(a, photo, 'promo', 'Temporal');
    await catalog.media(a, { action: 'rename', id: temp.id, title: 'Viernes' });
    await catalog.media(a, { action: 'favorite', id: temp.id, favorite: true });
    expect(
      await catalog.media(a, {
        action: 'list',
        filter: 'favorites',
        search: 'VIER',
      }),
    ).toMatchObject({
      total: 1,
      items: [{ id: temp.id, title: 'Viernes', used: false }],
    });
    expect(
      await catalog.media(b, { action: 'list', search: 'Viernes' }),
    ).toMatchObject({ total: 0 });
    await expect(
      catalog.media(b, { action: 'delete', id: temp.id }),
    ).rejects.toThrow();
    await expect(
      catalog.media(b, { action: 'rename', id: temp.id, title: 'Ajena' }),
    ).rejects.toThrow();
    await catalog.media(a, { action: 'delete', id: temp.id });
    await expect(
      catalog.media(a, { action: 'delete', id: temp.id }),
    ).rejects.toThrow();
    await expect(catalog.photo(saved.code, asset.id)).rejects.toThrow();
    const detail = await catalog.image(a, photo, 'photo', 'Detalle');
    await expect(catalog.photo(saved.code, detail.id)).rejects.toThrow();
    const card = await catalog.image(a, photo, 'cover', 'Tarjeta');
    await expect(catalog.photo(saved.code, card.id)).rejects.toThrow();
    const campaign = await catalog.image(a, photo, 'promo', 'Campaña');
    const profile = {
      sections: [
        {
          kind: 'carousel' as const,
          title: 'Novedades',
          text: '',
          refs: [campaign.id, banner.id],
        },
        {
          kind: 'featured' as const,
          title: 'Destacados',
          text: '',
          refs: [extra.id],
        },
      ],
      name: 'Casa Sol',
      logoStyle: 'wide',
      logoBackground: 'dark',
      titleFont: 'serif',
      announcement: 'Envíos los viernes',
      infoPosition: 'bottom',
      tagline: 'De casa',
      story: '',
      location: 'Cuenca',
      hours: '',
      whatsapp: '',
      instagram: '',
      mobile: 'list',
      desktop: 'grid',
      cover: banner.id,
      cardImage: card.id,
    };
    await expect(catalog.photo(saved.code, campaign.id)).rejects.toThrow();
    for (const block of [
      { ...profile.sections[0], refs: [campaign.id, foreign.id] },
      { ...profile.sections[1], refs: [foreign.id] },
      { ...profile.sections[0], refs: [campaign.id] },
    ]) {
      await expect(
        catalog.save(a, {
          ...updated,
          version: catalogVersion,
          profile: { ...profile, sections: [block] },
        }),
      ).rejects.toThrow();
    }
    await expect(catalog.photo(saved.code, banner.id)).rejects.toThrow();
    await expect(
      catalog.save(a, {
        ...updated,
        version: catalogVersion,
        profile: { ...profile, cover: foreign.id },
      }),
    ).rejects.toThrow();
    await expect(
      catalog.save(a, {
        ...updated,
        version: catalogVersion,
        profile: { ...profile, cardImage: foreign.id },
      }),
    ).rejects.toThrow();
    for (const gallery of [
      [foreign.id],
      [detail.id, detail.id],
      [banner.id],
      [detail.id, card.id, campaign.id, asset.id, banner.id],
    ]) {
      await expect(
        catalog.save(a, {
          ...updated,
          version: catalogVersion,
          listings: [
            {
              product: extra.id,
              description: '',
              hiddenPhoto: false,
              image: banner.id,
              gallery,
            },
          ],
        }),
      ).rejects.toThrow();
    }
    await catalog.save(a, {
      ...updated,
      version: catalogVersion++,
      logo: undefined,
      profile: { ...profile, logoId: asset.id },
      listings: [
        {
          product: product.id,
          description: 'Integral',
          hiddenPhoto: true,
          price: 175,
        },
        {
          product: extra.id,
          description: '',
          hiddenPhoto: false,
          image: banner.id,
          gallery: [detail.id],
        },
      ],
    });
    expect(await catalog.storefront(saved.code)).toMatchObject({
      name: 'Casa Sol',
      profile,
      items: [
        { price: 175, description: 'Integral', pictured: false },
        { pictured: true, price: 220, gallery: [detail.id] },
      ],
    });
    await expect(catalog.photo(saved.code, product.id)).rejects.toThrow();
    expect(await catalog.photo(saved.code, banner.id)).toEqual(
      await catalog.photo(saved.code, extra.id),
    );
    expect((await catalog.settings(a)).catalog?.logo).toEqual(branded.logo);
    expect(await catalog.photo(saved.code, campaign.id)).toBeInstanceOf(Buffer);
    expect(await catalog.photo(saved.code, card.id)).toBeInstanceOf(Buffer);
    expect(await catalog.photo(saved.code, detail.id)).toBeInstanceOf(Buffer);
    for (const id of [detail.id, banner.id, asset.id, campaign.id, card.id])
      await expect(catalog.media(a, { action: 'delete', id })).rejects.toThrow(
        /catálogo/,
      );
    const receipt = await catalog.cart(saved.code, {
      ...cart,
      version: catalogVersion,
      id: randomUUID(),
      delivery: form.delivery,
      items: [{ product: product.id, quantity: 2 }],
    });
    expect(await catalog.track(saved.code, receipt.tracking)).toMatchObject({
      items: [{ price: 175 }],
    });
    const single = randomUUID();
    await catalog.submit(saved.code, {
      ...form,
      id: single,
      version: catalogVersion,
    });
    expect((await catalog.settings(a)).requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: single, price: 175 }),
      ]),
    );
    await catalog.save(a, {
      ...updated,
      enabled: false,
      logo: undefined,
      version: catalogVersion,
    });
    await expect(catalog.photo(saved.code, card.id)).rejects.toThrow();
    await expect(catalog.photo(saved.code, detail.id)).rejects.toThrow();
    await expect(catalog.photo(saved.code, campaign.id)).rejects.toThrow();
    await expect(catalog.photo(saved.code, banner.id)).rejects.toThrow();
    await expect(
      catalog.media(a, { action: 'delete', id: asset.id }),
    ).rejects.toThrow(/catálogo/);
    expect(
      await catalog.media(a, { action: 'list', filter: 'unused' }),
    ).toMatchObject({ total: 1, items: [{ title: 'Logotipo' }] });
    await catalog.save(a, {
      ...updated,
      version: catalogVersion + 1,
      profile: { ...profile, sections: [], logoId: asset.id },
      logo: undefined,
    });
    await expect(catalog.photo(saved.code, campaign.id)).rejects.toThrow();
    expect(
      await catalog.media(a, { action: 'list', search: 'Campaña' }),
    ).toMatchObject({ items: [{ id: campaign.id, used: false }] });
    expect(await catalog.storefront(saved.code)).toMatchObject({
      items: [{ price: 175 }, { price: 220 }],
    });
    expect(await catalog.track(saved.code, first.tracking)).toEqual({
      items: [
        {
          name: 'Panes de casa · Pan',
          quantity: 3,
          price: 150,
          discount: 0,
          status: 'confirmed',
          delivery: cart.delivery,
        },
        {
          name: 'Panes de casa · Pan dulce',
          quantity: 2,
          price: 220,
          discount: 0,
          status: 'declined',
          delivery: cart.delivery,
        },
      ],
    });
    const promotion = {
      kind: 'coupon' as const,
      code: 'CASA20',
      percent: 20,
      margin: 20,
      start: '2020-01-01',
      end: '2090-01-01',
      products: [product.id, extra.id],
    };
    const listings = promotion.products.map((product) => ({
      product,
      price: 600,
      description: '',
      hiddenPhoto: false,
    }));
    const offer = {
      ...updated,
      version: catalogVersion + 2,
      listings,
      profile: { ...profile, campaign: promotion },
    };
    expect(await catalog.inspect(a, { campaign: promotion, listings })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sale: 480, cost: 360, valid: true }),
      ]),
    );
    await expect(
      catalog.save(a, {
        ...offer,
        profile: { ...profile, campaign: { ...promotion, margin: 30 } },
      }),
    ).rejects.toThrow(/margen/);
    const published = await catalog.save(a, offer);
    expect(JSON.stringify(await catalog.storefront(saved.code))).not.toContain(
      'CASA20',
    );
    const before = await catalog.stats(a, 7);
    const event = {
      visit: randomUUID(),
      version: published.version,
      seen: [product.id],
      added: [],
    };
    await catalog.visit(saved.code, event);
    await catalog.visit(saved.code, event);
    await catalog.visit(saved.code, {
      ...event,
      seen: [extra.id, product.id],
      added: [product.id],
    });
    await catalog.visit(saved.code, {
      ...event,
      visit: randomUUID(),
      seen: [next.id],
    });
    await catalog.visit(saved.code, {
      ...event,
      visit: randomUUID(),
      version: 1,
    });
    const discounted = {
      visit: event.visit,
      ...cart,
      id: randomUUID(),
      version: published.version,
      coupon: promotion.code,
      expectedTotal: 2400,
    };
    await expect(
      catalog.cart(saved.code, { ...discounted, coupon: 'FAKE' }),
    ).rejects.toThrow();
    await expect(
      catalog.cart(saved.code, { ...discounted, expectedTotal: 100 }),
    ).rejects.toThrow();
    expect(await catalog.coupon(saved.code, discounted)).toEqual({
      valid: true,
    });
    await expect(
      catalog.coupon(saved.code, { ...discounted, coupon: 'FAKE' }),
    ).rejects.toThrow();
    const promoCart = await catalog.cart(saved.code, discounted);
    await expect(
      catalog.cart(saved.code, { ...discounted, expectedTotal: 3000 }),
    ).rejects.toThrow();
    expect(await catalog.track(saved.code, promoCart.tracking)).toMatchObject({
      items: [{ price: 480 }, { price: 480 }],
    });
    const combo = await catalog.save(a, {
      ...offer,
      version: published.version,
      profile: {
        ...profile,
        campaign: { ...promotion, kind: 'combo', code: '' },
      },
    });
    expect(await catalog.cart(saved.code, discounted)).toEqual(promoCart);
    await catalog.cart(saved.code, {
      ...cart,
      id: randomUUID(),
      version: combo.version,
      expectedTotal: 3000,
    });
    await catalog.cart(saved.code, {
      ...cart,
      id: randomUUID(),
      version: combo.version,
      expectedTotal: 960,
      items: cart.items.map((i) => ({ ...i, quantity: 1 })),
    });
    const automatic = await catalog.save(a, {
      ...offer,
      version: combo.version,
      profile: {
        ...profile,
        campaign: { ...promotion, kind: 'auto', code: '' },
      },
    });
    await catalog.submit(saved.code, {
      ...form,
      id: randomUUID(),
      version: automatic.version,
      expectedTotal: 4800,
    });
    const stats = await catalog.stats(a, 7);
    expect(stats).toMatchObject({
      visits: 1,
      baskets: 1,
      converted: 1,
      confirmed: before.confirmed,
      amount: before.amount,
      requests: before.requests + 4,
      products: [
        { name: 'Pan', views: 1, adds: 1 },
        { name: 'Pan dulce', views: 1, adds: 0 },
      ],
    });
    expect(stats.campaigns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'coupon', requests: 1, savings: 600 }),
        expect.objectContaining({ kind: 'combo', requests: 1, savings: 240 }),
        expect.objectContaining({ kind: 'auto', requests: 1, savings: 1200 }),
      ]),
    );
    expect(await catalog.stats(b, 30)).toMatchObject({
      visits: 0,
      requests: 0,
      campaigns: [],
    });
    await pool.query(
      "UPDATE business_catalog_visits SET created_at=now()-interval '10 days' WHERE business_id=$1 AND visit=$2",
      [business, event.visit],
    );
    expect(await catalog.stats(a, 7)).toMatchObject({
      visits: 0,
      converted: 0,
    });
    expect(await catalog.stats(a, 30)).toMatchObject({
      visits: 1,
      converted: 1,
    });
    await expect(catalog.stats(a, 2)).rejects.toThrow();
    delete process.env.SOMA_LOCAL_CATALOG;
    await expect(catalog.storefront(saved.code)).rejects.toThrow();
  });
});
