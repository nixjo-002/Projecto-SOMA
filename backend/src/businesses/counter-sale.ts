import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { withdraw, type Lot } from './production';
import type { CounterSaleDto } from './dto/inventory.dto';

type Product = {
  id: string;
  name: string;
  recipe: string | null;
  portions: number;
  packaging: number;
  price: number;
};

// Called under lockBusiness. Keep the prepared cost in the same ledger used for delivered orders.
export async function counterSale(
  c: PoolClient,
  id: string,
  d: CounterSaleDto,
) {
  const {
    rows: [product],
  } = await c.query<Product>(
    `
 SELECT p.id,p.name,p.recipe,p.portions,p.packaging,p.price FROM business_products p
 WHERE p.business_id=$1 AND p.id=$2 AND NOT EXISTS (
   SELECT 1 FROM business_products newer WHERE newer.business_id=p.business_id
   AND newer.family=p.family AND newer.revision>p.revision)`,
    [id, d.product],
  );
  if (!product)
    throw new ConflictException('El producto cambió. Actualiza la lista.');
  const { rows: lots } = await c.query<Lot>(
    `
 SELECT id,amount::float8,remaining::float8,cents::float8 FROM business_lots
 WHERE business_id=$1 AND recipe=$2 AND remaining>0
 AND (expiry IS NULL OR expiry >= (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date)
 ORDER BY expiry NULLS LAST,created_at,id FOR UPDATE`,
    [id, product.recipe],
  );
  const required = d.quantity * product.portions;
  const available = lots.reduce((n, l) => n + l.remaining, 0);
  const prior: ReturnType<typeof withdraw>[] = [];
  if (d.source === 'stock') {
    if (available < required)
      throw new ConflictException(
        'Faltan porciones preparadas. Revisa el inventario o crea un pedido.',
      );
    let left = required;
    for (const lot of lots) {
      if (!left) break;
      const draw = withdraw(lot, Math.min(left, lot.remaining));
      prior.push(draw);
      left -= draw.amount;
    }
  } else if (available) {
    throw new ConflictException(
      'Ya hay porciones preparadas para esta receta. Revisa el inventario.',
    );
  }
  const prepared =
    d.source === 'external'
      ? d.unitCost! * d.quantity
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
    required,
    remaining: available - (d.source === 'stock' ? required : 0),
  };
  if (!d.confirm) return review;
  if (d.expectedCost !== cost)
    throw new ConflictException('El costo cambió. Revisa la venta de nuevo.');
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
  // A dedicated walk-in customer per business, never matched by a person's name or phone.
  await c.query(
    "INSERT INTO business_customers(business_id,id,name,phone) VALUES($1,$1,'Venta de mostrador','') ON CONFLICT (business_id,id) DO NOTHING",
    [id],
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
    `INSERT INTO business_orders(business_id,quote,customer,delivery,starts,finishes,completed_at,status,notes,production)
 VALUES($1,$2,$1,now(),now(),now(),now(),'delivered','',$3)`,
    [id, quote.id, production],
  );
  await c.query(
    'INSERT INTO business_collections(business_id,quote,sequence,cents,method,commercial) VALUES($1,$2,1,$3,$4,false)',
    [id, quote.id, sale, d.method],
  );
  for (const draw of prior)
    await c.query(
      'UPDATE business_lots SET remaining=remaining-$3 WHERE business_id=$1 AND id=$2',
      [id, draw.lot, draw.amount],
    );
  return { ...review, quote: quote.id, name: product.name };
}
