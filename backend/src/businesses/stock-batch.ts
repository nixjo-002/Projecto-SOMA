import type { Versions } from './supply-versions';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { calculate, type StoredRecipe } from './costing';
import { planRun, closeRun, type Lot } from './production';
import type { StockBatchDto } from './dto/inventory.dto';

// Consume ingredients for whole batches. Actual yield affects unit cost, never the ingredient draw.
export function planStockBatch(
  catalog: StoredRecipe[],
  lots: Lot[],
  d: StockBatchDto,
  versions: Versions = {},
) {
  const recipe = catalog.find((r) => r.id === d.recipe.toLowerCase());
  if (
    !recipe ||
    catalog.some(
      (r) => r.family === recipe.family && r.revision > recipe.revision,
    )
  )
    throw new ConflictException(
      'La receta cambió. Actualiza el inventario y vuelve a elegirla.',
    );
  const product = { portions: recipe.portions, packaging: 0 };
  const { preparations, cost } = calculate(
    recipe,
    product,
    { quantity: d.batches, price: 0, goal: 0 },
    catalog,
  );
  const run = planRun(
    { recipe, product, quantity: d.batches, cost, preparations, sale: 0 },
    lots,
    [],
    undefined,
    versions,
  );
  const grouped = new Map<
    string,
    Pick<
      (typeof run.steps)[number]['supplies'][number],
      'name' | 'supplier' | 'unit' | 'amount' | 'missing'
    >
  >();
  for (const step of run.steps)
    for (const item of step.supplies) {
      const { offer, name, supplier, unit, amount, missing } = item;
      const key = versions[offer] ?? offer;
      const prior = grouped.get(key);
      if (prior) {
        prior.amount += amount;
        prior.missing += missing;
      } else grouped.set(key, { name, supplier, unit, amount, missing });
    }
  const supplies = [...grouped.values()];
  const missing = supplies.some((s) => s.missing);
  if (d.confirm && missing)
    throw new ConflictException(
      'Faltan ingredientes. Revisa las existencias antes de guardar.',
    );
  const main = run.steps.at(-1)!;
  main.required = main.fresh = d.produced;
  const yields = run.steps.map((s) => ({
    recipe: s.recipe,
    produced: s === main ? d.produced : s.produced,
    keep: s === main ? 0 : s.produced - s.required,
    active: s.active,
    extras: s.extras,
  }));
  const result = closeRun(run, {
    packaging: 0,
    yields,
  });
  const output = result.results
    .filter((r) => r.keep)
    .map((r) => ({
      recipe: r.recipe,
      name: r.name,
      amount: r.keep,
      cents: r.held,
    }));
  output.push({
    recipe: recipe.id,
    name: recipe.name,
    amount: d.produced,
    cents: result.total,
  });
  const total = result.total + result.retained;
  if (!Number.isSafeInteger(total) || total > 100000000000)
    throw new BadRequestException('Reduce la cantidad de tandas.');
  if (d.confirm && d.expectedCost !== total)
    throw new ConflictException('El costo cambió. Revisa la tanda de nuevo.');
  const review = {
    missing,
    supplies,
    ...(!missing
      ? {
          output,
          total,
          materials: result.materials,
          labor: result.labor,
          extras: result.extras,
        }
      : {}),
  };
  return {
    review,
    output,
    detail: {
      name: recipe.name,
      portions: d.produced,
      batches: d.batches,
      cents: total,
      batchSteps: run.steps,
      output,
    },
  };
}
