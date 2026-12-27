import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import sharp from 'sharp';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb('Mi negocio con PostgreSQL', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const service = new BusinessesService({
    getPool: () => pool,
  } as DatabaseService);
  const owners = [randomUUID(), randomUUID()];
  const [a, b] = owners;
  beforeAll(async () => {
    for (const id of owners) {
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Casa','Miel',$2,$3,'!')",
        [
          id,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          id + '@example.invalid',
        ],
      );
      await service.create(id, 'Casa Miel');
    }
  });
  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
    await pool.end();
  });
  it('guarda costos privados, evita sobrescrituras y permite limpiarlos', async () => {
    const values = {
      rate: '4,50',
      monthlyLight: '12',
      monthlyBatches: '40',
      water: '6',
      waterBatches: '40',
      refill: '3',
      batches: '20',
    };
    const saved = await service.saveDefaults(a, { revision: 0, values });
    expect(saved).toEqual({ revision: 1, values: { ...values, rate: '4.50' } });
    await expect(
      service.saveDefaults(a, { revision: 0, values: {} }),
    ).rejects.toThrow('cambiaron');
    expect(await service.dashboard(a)).toMatchObject({ costDefaults: saved });
    expect(await service.dashboard(b)).toMatchObject({
      costDefaults: { revision: 0, values: {} },
    });
    expect(await service.summary(a)).not.toHaveProperty('costDefaults');
    await service.saveDefaults(a, { revision: 1, values: {} });
    expect(await service.dashboard(a)).toMatchObject({
      costDefaults: { revision: 2, values: {} },
    });
  });
  it('aísla negocios, fotos y ofertas y conserva el costo al cambiar de proveedor', async () => {
    const input = {
      name: 'Cacao',
      supplier: 'Sierra',
      unit: 'g',
      size: 1000,
      cents: 800,
    };
    const o = await service.offer(a, input);
    const r = {
      name: 'Brownie',
      ingredients: [{ offer: o.id, quantity: 300 }],
      portions: 12,
      active: 30,
      waiting: 40,
      hourly: 600,
      extras: 460,
      steps: '',
    };
    await expect(service.recipe(b, r)).rejects.toThrow('Oferta');
    const recipe = await service.recipe(a, r);
    const photo = (
      await sharp({
        create: { width: 10, height: 10, channels: 3, background: 'red' },
      })
        .jpeg()
        .toBuffer()
    ).toString('base64');
    const p = await service.product(a, {
      name: 'Unidad',
      price: 150,
      packaging: 20,
      portions: 1,
      photo,
    });
    await expect(service.photo(b, p.id)).rejects.toThrow();
    expect((await service.photo(a, p.id)).photo).toBeTruthy();
    await service.link(a, p.id, recipe.id);
    const q = {
      product: p.id,
      quantity: 12,
      price: 150,
      goal: 30,
      offers: [o.id],
      save: true,
    };
    await expect(service.quote(b, q)).rejects.toThrow();
    expect((await service.quote(a, q)).cost).toBe(1240);
    const before = await service.dashboard(a);
    if (!('costDefaults' in before)) throw new Error('Falta el negocio');
    await service.saveDefaults(a, {
      revision: before.costDefaults.revision,
      values: { rate: '9.00', water: '10', waterBatches: '25' },
    });
    expect((await service.quote(a, { ...q, save: false })).cost).toBe(1240);
    const other = await service.offer(a, {
      ...input,
      supplier: 'Valle',
      size: 500,
      cents: 450,
    });
    expect(
      (await service.quote(a, { ...q, save: false, offers: [other.id] })).cost,
    ).toBe(1270);
    const revised = {
      ...r,
      previous: recipe.id,
      ingredients: [{ offer: o.id, quantity: 300, waste: 20 }],
    };
    const v2 = await service.recipe(a, revised);
    expect(v2.revision).toBe(2);
    await expect(service.recipe(a, revised)).rejects.toThrow('reciente');
    const filled = {
      ...r,
      ingredients: [],
      components: [{ recipe: v2.id, quantity: 1 }],
    };
    await expect(service.recipe(b, filled)).rejects.toThrow('Subreceta');
    const filledId = await service.recipe(a, filled);
    await expect(
      service.recipe(a, {
        ...revised,
        previous: v2.id,
        components: [{ recipe: filledId.id, quantity: 2 }],
      }),
    ).rejects.toThrow('sí misma');
    const updated = {
      previous: p.id,
      name: 'Unidad',
      recipe: v2.id,
      price: 180,
      packaging: 20,
      portions: 1,
    };
    await expect(
      service.product(b, { ...updated, recipe: undefined }),
    ).rejects.toThrow('Versión');
    const product = await service.product(a, updated);
    expect(await service.photo(a, product.id)).toEqual(
      await service.photo(a, p.id),
    );
    await expect(service.product(a, updated)).rejects.toThrow('reciente');
    expect(
      (await service.quote(a, { ...q, product: product.id, save: false })).cost,
    ).toBe(1300);
    const without = await service.product(a, {
      ...updated,
      recipe: filledId.id,
      previous: product.id,
      removePhoto: true,
    });
    await expect(service.photo(a, without.id)).rejects.toThrow();
    expect(
      (
        await service.quote(a, {
          ...q,
          offers: [],
          product: without.id,
          save: false,
        })
      ).cost,
    ).toBe(2060);
    const owner = await service.dashboard(a);
    const otherPanel = await service.dashboard(b);
    if (!owner.shop || !otherPanel.shop)
      throw Error('Falta un negocio de prueba');
    expect(owner.quotes).toMatchObject([{ snapshot: { cost: 1240 } }]);
    expect(otherPanel.quotes).toEqual([]);
    await pool.query(
      `INSERT INTO business_quotes(business_id,product,snapshot,created_at)
      SELECT business_id,product,snapshot,created_at+interval '1 day' FROM business_quotes
      CROSS JOIN generate_series(1,50) WHERE id=$1`,
      [owner.quotes[0].id],
    );
    const first = await service.dashboard(a);
    if (!first.shop) throw Error('Falta el negocio');
    expect(first.moreQuotes).toBe(true);
    expect(new Set(first.quotes.map((x) => x.id)).size).toBe(50);
    const cursor = first.quotes[49].id;
    expect(await service.earlierQuotes(a, cursor)).toMatchObject({
      moreQuotes: false,
      quotes: [{ id: owner.quotes[0].id, snapshot: { cost: 1240 } }],
    });
    expect(await service.earlierQuotes(b, cursor)).toEqual({
      moreQuotes: false,
      quotes: [],
    });
  });
});
