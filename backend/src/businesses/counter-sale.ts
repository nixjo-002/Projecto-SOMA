import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { withdraw, type Lot } from './production';
import type {
  CounterCartDto,
  CounterItemDto,
  CounterSaleDto,
} from './dto/inventory.dto';

type Product = {
  id: string;
  name: string;
  recipe: string | null;
  stockOffer: string | null;
  portions: number;
  packaging: number;
  price: number;
};

// Las compras se guardan en centésimas de unidad. Las recetas usan porciones enteras.
const unitScale = 100;
function queueKey(item: { recipe: string | null; offer: string | null }) {
  return item.offer ? 'offer:' + item.offer : 'recipe:' + item.recipe;
}
function calculateLine(product: Product, d: CounterItemDto, lots: Lot[]) {
  const scale = product.stockOffer ? unitScale : 1;
  const required = d.quantity * product.portions * scale;
  if (product.stockOffer && d.source !== 'stock')
    throw new ConflictException(
      'Este producto usa inventario. Actualiza las existencias antes de vender.',
    );
  // Solo el prorrateo de receta puede diferir hasta medio centavo por unidad.
  if (
    d.recipeTotal !== undefined &&
    (d.source !== 'external' ||
      !product.recipe ||
      !Number.isSafeInteger(d.recipeTotal) ||
      d.recipeTotal <= 0 ||
      !Number.isSafeInteger(d.unitCost) ||
      Math.abs(d.recipeTotal - d.unitCost! * d.quantity) >
        Math.floor(d.quantity / 2))
  )
    throw new BadRequestException('Revisa el costo de la receta.');
  const available = lots.reduce((n, l) => n + l.remaining, 0);
  const prior: ReturnType<typeof withdraw>[] = [];
  if (d.source === 'stock') {
    if (available < required)
      throw new ConflictException(
        product.stockOffer
          ? 'No hay suficientes unidades disponibles. Revisa las compras y los vencimientos.'
          : 'Faltan porciones preparadas. Revisa el inventario o crea un pedido.',
      );
    let left = required;
    for (const lot of lots) {
      if (!left) break;
      if (!lot.remaining) continue;
      const draw = withdraw(lot, Math.min(left, lot.remaining));
      prior.push(draw);
      left -= draw.amount;
    }
  } else if (lots.length) {
    throw new ConflictException(
      'Ya hay porciones preparadas para esta receta. Revisa el inventario.',
    );
  }
  const prepared =
    d.source === 'external'
      ? (d.recipeTotal ?? d.unitCost! * d.quantity)
      : prior.reduce((n, l) => n + l.cents, 0);
  const packaging = product.packaging * d.quantity;
  const cost = prepared + packaging;
  if (!Number.isSafeInteger(cost) || cost < 0 || cost > 100000000000)
    throw new BadRequestException('Revisa el costo del producto.');
  const sale = d.price * d.quantity;
  const review = {
    sale,
    cost,
    prepared,
    packaging,
    profit: sale - cost,
    required: required / scale,
    remaining: Math.floor(
      (available - (d.source === 'stock' ? required : 0)) / scale,
    ),
  };
  return { product, d, prior, review };
}

async function storeLine(
  c: PoolClient,
  id: string,
  line: ReturnType<typeof calculateLine>,
  method: CounterSaleDto['method'],
  cart: string | null,
) {
  const { product, d, prior, review } = line;
  const { sale, cost, packaging, prepared } = review;
  const snapshot = {
    counter: true,
    product,
    quantity: d.quantity,
    price: d.price,
    sale,
    cost,
    profit: sale - cost,
    batches: 0,
    minutes: 0,
    spare: 0,
  };
  const {
    rows: [quote],
  } = await c.query<{ id: string }>(
    'INSERT INTO business_quotes(business_id,product,snapshot) VALUES($1,$2,$3) RETURNING id',
    [id, d.product, snapshot],
  );
  const production = {
    counter: d.source,
    prior,
    steps: [],
    estimated: cost,
    packaging,
    sale,
    result: {
      total: cost,
      profit: sale - cost,
      variance: 0,
      packaging,
      reused: prepared,
      retained: 0,
      materials: 0,
      labor: 0,
      extras: 0,
      results: [],
    },
  };
  await c.query(
    `INSERT INTO business_orders(business_id,quote,customer,delivery,starts,finishes,completed_at,status,notes,production,sale_cart)
 VALUES($1,$2,$1,now(),now(),now(),now(),'delivered','',$3,$4)`,
    [id, quote.id, production, cart],
  );
  await c.query(
    'INSERT INTO business_collections(business_id,quote,sequence,cents,method,commercial) VALUES($1,$2,1,$3,$4,false)',
    [id, quote.id, sale, method],
  );
  for (const draw of prior)
    await c.query(
      'UPDATE business_lots SET remaining=remaining-$3 WHERE business_id=$1 AND id=$2',
      [id, draw.lot, draw.amount],
    );
  return {
    ...review,
    quote: quote.id,
    name: product.name,
    source: d.source,
    stockOffer: product.stockOffer,
  };
}

// Caller holds the business lock. All presentations share a single mutable FEFO queue per recipe or purchased article.
export async function counterCart(
  c: PoolClient,
  id: string,
  d: CounterCartDto,
  withoutStock = false,
  flexible = false,
) {
  const ids = d.items.map((item) => item.product.toLowerCase());
  const { rows: products } = await c.query<Product>(
    `
 SELECT p.id,p.name,p.recipe,p.stock_offer AS "stockOffer",p.portions,p.packaging,p.price FROM business_products p
 WHERE p.business_id=$1 AND p.id=ANY($2::uuid[]) AND NOT EXISTS (
 SELECT 1 FROM business_products newer WHERE newer.business_id=p.business_id
 AND newer.family=p.family AND newer.revision>p.revision)`,
    [id, ids],
  );
  if (products.length !== ids.length)
    throw new ConflictException(
      'El producto cambió o está repetido. Actualiza la lista.',
    );
  const { rows: lots } = withoutStock
    ? { rows: [] }
    : await c.query<Lot>(
        `
 SELECT id,recipe,offer,amount::float8,remaining::float8,cents::float8 FROM business_lots
 WHERE business_id=$1 AND (recipe=ANY($2::uuid[]) OR offer=ANY($3::uuid[])) AND remaining>0
 AND (expiry IS NULL OR expiry >= (statement_timestamp() AT TIME ZONE 'America/Guayaquil')::date)
 ORDER BY expiry NULLS LAST,created_at,id FOR UPDATE`,
        [
          id,
          products.map((p) => p.recipe).filter(Boolean),
          products.map((p) => p.stockOffer).filter(Boolean),
        ],
      );
  const queues = new Map<string, Lot[]>();
  for (const lot of lots) {
    const queue = queues.get(queueKey(lot)) ?? [];
    queue.push(lot);
    queues.set(queueKey(lot), queue);
  }
  const lines = d.items.map((item, i) => {
    const product = products.find((p) => p.id === ids[i])!;
    if (
      item.separate &&
      (!flexible || item.source !== 'external' || !product.recipe)
    )
      throw new ConflictException('Revisa el origen de la venta.');
    return calculateLine(
      product,
      item,
      item.separate
        ? []
        : (queues.get(
            queueKey({ recipe: product.recipe, offer: product.stockOffer }),
          ) ?? []),
    );
  });
  const sale = lines.reduce((sum, line) => sum + line.review.sale, 0);
  const cost = lines.reduce((sum, line) => sum + line.review.cost, 0);
  const packaging = lines.reduce((sum, line) => sum + line.review.packaging, 0);
  const result = {
    sale,
    cost,
    packaging,
    prepared: cost - packaging,
    profit: sale - cost,
    items: lines.map((l) => ({ ...l.review, name: l.product.name })),
  };
  if (!d.confirm) return { ...result, saved: [], cart: null };
  if (cost !== d.expectedCost)
    throw new ConflictException('El costo cambió. Revisa la venta de nuevo.');
  // A dedicated walk-in customer per business, never matched by a person's name or phone.
  await c.query(
    "INSERT INTO business_customers(business_id,id,name,phone) VALUES($1,$1,'Venta de mostrador','') ON CONFLICT (business_id,id) DO NOTHING",
    [id],
  );

  const cart = lines.length > 1 ? randomUUID() : null;
  if (cart)
    await c.query('INSERT INTO business_carts(business_id,id) VALUES($1,$2)', [
      id,
      cart,
    ]);
  const saved: Awaited<ReturnType<typeof storeLine>>[] = [];
  for (const line of lines)
    saved.push(await storeLine(c, id, line, d.method, cart));
  if (cart)
    await c.query(
      `INSERT INTO business_sale_payments(business_id,cart,sequence,cents,method,reference,commercial) VALUES($1,$2,1,$3,$4,'',false)`,
      [id, cart, sale, d.method],
    );
  return { ...result, saved, cart };
}
