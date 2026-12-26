import type { Ingredient, Recipe } from './costing';

type Batch = { recipe: Recipe; batches: number };
export type Production = Batch & { preparations?: Batch[] };

// La compra se calcula con las ofertas congeladas, incluso en cotizaciones
// anteriores al listado de compras. Agrupar antes de redondear a paquetes.
export function shopping(plan: Production) {
  return shoppingFor([plan]);
}
function gcd(a: bigint, b: bigint) {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}
export function shoppingFor(plans: Production[]) {
  const totals = new Map<
    string,
    { item: Ingredient; units: bigint; scale: bigint }
  >();
  for (const { recipe, batches } of plans.flatMap((plan) => [
    plan,
    ...(plan.preparations ?? []),
  ])) {
    for (const item of recipe.ingredients) {
      const use = totals.get(item.id) ?? { item, units: 0n, scale: 1n };
      const usable = BigInt(100 - (item.waste ?? 0));
      use.units =
        use.units * usable +
        use.scale * BigInt(item.quantity) * BigInt(batches) * 100n;
      use.scale *= usable;
      const common = gcd(use.units, use.scale);
      use.units /= common;
      use.scale /= common;
      totals.set(item.id, use);
    }
  }
  const items = Array.from(totals.values(), ({ item, units, scale }) => {
    const { id, name, unit, size, supplier, cents } = item;
    const pack = scale * BigInt(size);
    const packs = Number((units + pack - 1n) / pack);
    const precision = unit === 'u' ? 1n : 100n;
    const gross =
      Number((units * precision + scale - 1n) / scale) / Number(precision);
    return {
      id,
      name,
      unit,
      size,
      supplier,
      packs,
      gross,
      cost: packs * cents,
    };
  });
  return { items, total: items.reduce((total, line) => total + line.cost, 0) };
}
