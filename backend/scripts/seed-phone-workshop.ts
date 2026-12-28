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
    const cakeNames = [
      'Bizcocho de vainilla',
      'Crema de chocolate',
      'Torta de vainilla con chocolate',
    ];
    const present = await c.query(
      'SELECT 1 FROM business_recipes WHERE business_id=$1 AND name=ANY($2::text[]) LIMIT 1',
      [shop.id, cakeNames],
    );
    // No enlazar una preparación propia del usuario solo porque coincide el nombre.
    if (!present.rowCount) {
      const [flourId, sugar, butter, eggs, chocolate, milk, vanilla] = ids;
      const sponge = await service.recipe(user.id, {
        name: cakeNames[0],
        portions: 1,
        active: 20,
        waiting: 65,
        hourly: 450,
        extras: 45,
        steps:
          'Una tanda produce un bizcocho entero para una torta de 12 porciones.',
        ingredients: [
          { offer: flourId, quantity: 250 },
          { offer: sugar, quantity: 180 },
          { offer: butter, quantity: 120 },
          { offer: eggs, quantity: 4 },
          { offer: milk, quantity: 120 },
          { offer: vanilla, quantity: 5 },
        ],
        stages: [
          {
            kind: 'active',
            minutes: 20,
            instruction: 'Batir, mezclar y pasar al molde',
          },
          { kind: 'waiting', minutes: 35, instruction: 'Hornear' },
          { kind: 'waiting', minutes: 30, instruction: 'Dejar enfriar' },
        ],
      });
      const cream = await service.recipe(user.id, {
        name: cakeNames[1],
        portions: 12,
        active: 15,
        waiting: 20,
        hourly: 450,
        extras: 10,
        steps:
          'Divide la crema en 12 porciones iguales para calcular el relleno y la decoración.',
        ingredients: [
          { offer: chocolate, quantity: 300 },
          { offer: butter, quantity: 150 },
        ],
        stages: [
          {
            kind: 'active',
            minutes: 15,
            instruction: 'Fundir el chocolate, templar y batir con mantequilla',
          },
          {
            kind: 'waiting',
            minutes: 20,
            instruction: 'Dejar reposar la crema',
          },
        ],
      });
      const cake = await service.recipe(user.id, {
        name: cakeNames[2],
        portions: 12,
        active: 20,
        waiting: 0,
        hourly: 450,
        extras: 0,
        steps:
          'Ejemplo de montaje. De las 12 porciones de crema se usan 9 y sobran 3.',
        ingredients: [],
        components: [
          {
            recipe: sponge.id,
            quantity: 1,
            uses: [{ role: 'base', quantity: 1 }],
          },
          {
            recipe: cream.id,
            quantity: 9,
            uses: [
              { role: 'filling', quantity: 6 },
              { role: 'finish', quantity: 3 },
            ],
          },
        ],
        stages: [
          {
            kind: 'active',
            minutes: 10,
            instruction:
              'Cortar el bizcocho y rellenar con 6 porciones de crema',
          },
          {
            kind: 'active',
            minutes: 10,
            instruction: 'Decorar con otras 3 porciones de crema',
          },
        ],
      });
      for (const whole of [true, false]) {
        await service.product(user.id, {
          name: cakeNames[2] + (whole ? ' · entera' : ' · porción'),
          icon: 'cake',
          recipe: cake.id,
          portions: whole ? 12 : 1,
          price: whole ? 2800 : 275,
          packaging: whole ? 120 : 20,
        });
      }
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
