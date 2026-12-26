import { replacementRecipes, type Offer } from './price-review';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { calculate, type StoredRecipe } from './costing';
import type { CampaignDto } from './dto/catalog.dto';

type Prices = Record<string, { price?: number }>;
type Item = {
  id: string;
  name: string;
  recipe: string;
  portions: number;
  packaging: number;
  price: number;
};
type Line = { product: string; quantity: number };
export function activeCampaign(c?: CampaignDto, now = Date.now()) {
  const day = new Date(now - 18000000).toISOString().slice(0, 10);
  return c && c.start <= day && day <= c.end ? c : undefined;
}
export function discounted(price: number, percent: number) {
  return Math.round((price * (100 - percent)) / 100);
}
export function eligible(
  c: CampaignDto | undefined,
  lines: Line[],
  coupon?: string,
) {
  if (
    coupon &&
    (!c ||
      c.kind !== 'coupon' ||
      coupon !== c.code ||
      !lines.some((l) => c.products.includes(l.product)))
  )
    throw new ConflictException('Cupón no aplicable.');
  if (!c || (c.kind === 'coupon' && !coupon)) return [];
  if (c.kind === 'combo') {
    const quantities = c.products.map(
      (id) => lines.find((l) => l.product === id)?.quantity,
    );
    if (!quantities[0] || new Set(quantities).size !== 1) return [];
  }
  return c.products;
}
async function items(db: PoolClient, id: string, ids: string[]) {
  const { rows } = await db.query<Item>(
    'SELECT id,name,recipe,portions,packaging,price FROM business_products WHERE business_id=$1 AND id=ANY($2::uuid[])',
    [id, ids],
  );
  if (rows.length !== ids.length)
    throw new BadRequestException('Revisa los productos de la promoción.');
  return rows;
}
async function recipes(db: PoolClient, id: string) {
  const book = (
    await db.query<StoredRecipe>(
      'SELECT id,name,family,revision,steps,portions,active,waiting,hourly,extras,ingredients,components FROM business_recipes WHERE business_id=$1',
      [id],
    )
  ).rows;
  const { rows } = await db.query<Offer>(
    'SELECT id,name,supplier,unit,size,cents,created_at FROM business_offers WHERE business_id=$1 ORDER BY created_at DESC,id DESC',
    [id],
  );
  return replacementRecipes(book, rows);
}
function evaluate(
  product: Item,
  price: number,
  quantity: number,
  c: CampaignDto,
  book: StoredRecipe[],
) {
  const recipe = book.find((r) => r.id === product.recipe);
  if (!recipe)
    throw new BadRequestException('Falta la receta de ' + product.name);
  const sale = discounted(price, c.percent);
  const { cost, suggested } = calculate(
    recipe,
    product,
    { quantity, price: sale, goal: c.margin },
    book,
  );
  return {
    name: product.name,
    price,
    sale,
    cost,
    minimum: suggested,
    valid: sale >= Math.max(1, suggested) && sale < price,
  };
}
export async function inspectCampaign(
  db: PoolClient,
  id: string,
  c: CampaignDto,
  listings: Prices,
) {
  for (const day of [c.start, c.end]) {
    const stamp = Date.parse(day + 'T00:00:00Z');
    if (
      !Number.isFinite(stamp) ||
      new Date(stamp).toISOString().slice(0, 10) !== day
    )
      throw new BadRequestException('Fecha de promoción inválida.');
  }
  if (
    c.start > c.end ||
    (c.kind === 'coupon') !== !!c.code ||
    (c.kind === 'combo' && c.products.length < 2) ||
    c.products.some((key) => !Object.hasOwn(listings, key))
  )
    throw new BadRequestException(
      'Revisa fechas, código y productos de la promoción.',
    );
  const products = await items(db, id, c.products);
  const book = await recipes(db, id);
  return products.map((p) =>
    evaluate(p, listings[p.id]?.price ?? p.price, 1, c, book),
  );
}
export async function priceLines(
  db: PoolClient,
  id: string,
  store: { profile?: { campaign?: CampaignDto }; listings: Prices },
  lines: Line[],
  order: { coupon?: string; expectedTotal?: number },
) {
  const c = activeCampaign(store.profile?.campaign);
  const selected = eligible(c, lines, order.coupon);
  const products = await items(
    db,
    id,
    lines.map((l) => l.product),
  );
  const book = selected.length ? await recipes(db, id) : [];
  const priced = lines.map((line) => {
    const product = products.find((p) => p.id === line.product)!;
    const price = store.listings[line.product]?.price ?? product.price;
    if (!c || !selected.includes(line.product))
      return { ...line, price, promo: null, list: price };
    const quote = evaluate(product, price, line.quantity, c, book);
    if (!quote.valid)
      throw new ConflictException('Revisa el precio de la oferta.');
    return { ...line, price: quote.sale, promo: c.kind, list: price };
  });
  const total = priced.reduce(
    (sum, line) => sum + line.price * line.quantity,
    0,
  );
  if (order.expectedTotal !== undefined && order.expectedTotal !== total)
    throw new ConflictException('El total cambió. Actualiza el catálogo.');
  return priced;
}
