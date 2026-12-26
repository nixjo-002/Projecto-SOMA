import type { Ingredient, Recipe } from './costing';

type Batch = { recipe: Recipe; batches: number };
export type Production = Batch & { preparations?: Batch[] };

// La compra se calcula con las ofertas congeladas, incluso en cotizaciones
// anteriores al listado de compras. Agrupar antes de redondear a paquetes.
export function shopping(plan: Production) {
  return shoppingFor([plan]);
}
// El inventario reserva centésimas por preparación y unidades enteras para piezas.
export function requiredHundredths(item: Ingredient, batches: number) {
  const usable = BigInt(100 - (item.waste ?? 0));
  const step = item.unit === 'u' ? 100n : 1n;
  const divisor = usable * step;
  const amount = BigInt(item.quantity) * BigInt(batches) * 10000n;
  return ((amount + divisor - 1n) / divisor) * step;
}

export function shoppingFor(plans: Production[]) {
  const totals = new Map<string, { item: Ingredient; units: bigint }>();
  for (const { recipe, batches } of plans.flatMap((plan) => [
    plan,
    ...(plan.preparations ?? []),
  ])) {
    for (const item of recipe.ingredients) {
      const use = totals.get(item.id) ?? { item, units: 0n };
      use.units += requiredHundredths(item, batches);
      totals.set(item.id, use);
    }
  }
  const items = Array.from(totals.values(), ({ item, units }) => {
    const { id, name, unit, size, supplier, cents } = item;
    const pack = 100n * BigInt(size);
    const packs = Number((units + pack - 1n) / pack);
    const gross = Number(units) / 100;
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
