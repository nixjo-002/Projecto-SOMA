// Local demo only. Run from backend with npx ts-node -T scripts/seed-phone-workshop.ts.
import { Pool } from 'pg';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { BusinessesService } from '../src/businesses/businesses.service';
import type { DatabaseService } from '../src/database.service';

const materials = [
  ['Azúcar', 'sugar', 'g', 1000, 125],
  ['Mantequilla', 'butter', 'g', 500, 460],
  ['Huevos', 'egg', 'u', 12, 240],
  ['Chocolate', 'chocolate', 'g', 500, 525],
  ['Leche', 'milk', 'ml', 1000, 115],
  ['Esencia de vainilla', 'vanilla', 'ml', 100, 185],
] as const;

const examples = [
  [
    'Brownies de chocolate',
    'brownie',
    12,
    [150, 180, 150, 3, 220, 0, 0],
    'Fundir el chocolate con la mantequilla',
    'Incorporar huevos, azúcar y harina. Extender en el molde.',
    25,
    'Cortar en doce cuadrados',
    275,
    4,
  ],
  [
    'Galletas con chispas',
    'cookie',
    24,
    [300, 150, 160, 2, 180, 0, 5],
    'Batir mantequilla con azúcar y vainilla',
    'Añadir huevos, harina y chocolate picado. Formar 24 bolitas.',
    14,
    'Separar las galletas y empacar',
    135,
    6,
  ],
  [
    'Cupcakes de vainilla',
    'cupcake',
    12,
    [220, 140, 100, 2, 0, 120, 8],
    'Batir mantequilla, azúcar y huevos',
    'Alternar leche, vainilla y harina. Repartir en doce capacillos.',
    20,
    'Desmoldar y preparar las cajas',
    210,
    4,
  ],
] as const;

async function seed() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5433,
    database: 'soma_phone_25',
    user: 'soma',
    password: process.env.DB_PASSWORD,
  });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const {
      rows: [user],
    } = await c.query<{ id: string }>(
      "SELECT id FROM users WHERE cedula='1700000001' AND telefono='0900000001' AND current_database()='soma_phone_25' FOR UPDATE",
    );
    if (!user) throw Error('Falta la cuenta ficticia de Ana.');
    const service = new BusinessesService({
      getPool: () => c,
    } as unknown as DatabaseService);
    if (!(await service.summary(user.id)))
      await service.create(user.id, 'Dulce Taller', 'preparations');
    const shop = await service.summary(user.id);
    if (!shop || shop.name !== 'Dulce Taller')
      throw Error('Se esperaba el negocio de demostración Dulce Taller.');
    const profile = await c.query(
      `UPDATE businesses SET activity='preparations'
        WHERE id=$1 AND owner_id=$2
          AND (activity IS NULL OR activity='preparations')
          AND NOT EXISTS (
            SELECT 1 FROM business_products WHERE business_id=$1 AND recipe IS NULL
          )`,
      [shop.id, user.id],
    );
    if (!profile.rowCount)
      throw Error('Revisa los productos sin receta antes de usar esta demo.');
    const offers = await c.query<{ id: string; name: string; unit: string }>(
      'SELECT id,name,unit FROM business_offers WHERE business_id=$1 ORDER BY created_at DESC',
      [shop.id],
    );
    const flour = offers.rows.find(
      (o) => o.name === 'Harina' && o.unit === 'g',
    );
    const ids = [
      flour?.id ??
        (
          await service.offer(user.id, {
            name: 'Harina',
            unit: 'g',
            size: 1000,
            cents: 165,
            supplier: 'Molino Demo',
            icon: 'flour',
          })
        ).id,
    ];
    for (const [name, icon, unit, size, cents] of materials) {
      const old = offers.rows.find((o) => o.name === name && o.unit === unit);
      ids.push(
        old?.id ??
          (
            await service.offer(user.id, {
              name,
              icon,
              unit,
              size,
              cents,
              supplier:
                icon === 'milk' || icon === 'butter'
                  ? 'Lácteos Demo'
                  : 'Mercado Demo',
            })
          ).id,
      );
    }
    for (const [
      name,
      icon,
      portions,
      amounts,
      start,
      mix,
      bake,
      end,
      price,
      box,
    ] of examples) {
      const exists = await c.query(
        'SELECT 1 FROM business_recipes WHERE business_id=$1 AND name=$2',
        [shop.id, name],
      );
      if (exists.rowCount) continue;
      const photo = (
        await sharp(
          resolve(__dirname, '../../mobile/assets/items/' + icon + '.webp'),
        )
          .flatten({ background: '#fff7ec' })
          .jpeg({ quality: 94 })
          .toBuffer()
      ).toString('base64');
      const recipe = await service.recipe(user.id, {
        name,
        portions,
        photo,
        active: 30,
        waiting: bake + 20,
        hourly: 450,
        extras: 35,
        steps:
          'Ejemplo para practicar costos y presentaciones. Ajusta cantidades y tiempos a tu preparación.',
        ingredients: amounts.flatMap((quantity, i) =>
          quantity ? [{ offer: ids[i], quantity }] : [],
        ),
        stages: [
          { kind: 'active', minutes: 10, instruction: start },
          { kind: 'active', minutes: 15, instruction: mix },
          { kind: 'waiting', minutes: bake, instruction: 'Hornear' },
          { kind: 'waiting', minutes: 20, instruction: 'Dejar enfriar' },
          { kind: 'active', minutes: 5, instruction: end },
        ],
      });
      for (const n of [1, box])
        await service.product(user.id, {
          name: name + (n === 1 ? ' · unidad' : ' · caja de ' + n),
          icon,
          recipe: recipe.id,
          portions: n,
          price: n === 1 ? price : price * n - 50,
          packaging: n === 1 ? 15 : 65,
          photo,
        });
    }
    await c.query('COMMIT');
    console.log('Ejemplos preparados.');
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
}
void seed();
