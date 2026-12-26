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
    const other = await service.offer(a, {
      ...input,
      supplier: 'Valle',
      size: 500,
      cents: 450,
    });
    expect(
      (await service.quote(a, { ...q, save: false, offers: [other.id] })).cost,
    ).toBe(1270);
    expect((await service.dashboard(a)).quotes).toMatchObject([
      { snapshot: { cost: 1240 } },
    ]);
    expect((await service.dashboard(b)).quotes).toEqual([]);
  });
});
