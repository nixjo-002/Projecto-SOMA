import { requiredHundredths } from './shopping';
import { BadRequestException } from '@nestjs/common';
import type {
  OfferDto,
  RecipeDto,
  ProductDto,
  QuoteDto,
} from './dto/business.dto';

export type Ingredient = OfferDto & {
  id: string;
  quantity: number;
  waste?: number;
};
export type Recipe = Omit<RecipeDto, 'ingredients' | 'previous'> & {
  ingredients: Ingredient[];
};
export type StoredRecipe = Recipe & {
  id: string;
  family: string;
  revision: number;
};

// Ordenar de padres a hijos permite sumar el consumo de una misma preparación
// antes de redondear a tandas. Una revisión nunca puede incluir a su propia familia.
export function dependencies(
  root: Recipe,
  catalog: StoredRecipe[],
  family?: string,
) {
  const byId = new Map(catalog.map((r) => [r.id, r]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const ordered: StoredRecipe[] = [];
  function visit(r: Recipe) {
    for (const part of r.components ?? []) {
      const child = byId.get(part.recipe);
      if (!child)
        throw new BadRequestException('Subreceta no disponible en tu negocio.');
      if (child.family === family || visiting.has(child.id))
        throw new BadRequestException(
          'Una receta no puede incluirse a sí misma, ni a través de otra preparación.',
        );
      if (visited.has(child.id)) continue;
      if (visiting.size + visited.size >= 60)
        throw new BadRequestException(
          'Se admiten hasta 60 subrecetas por preparación.',
        );
      visiting.add(child.id);
      visit(child);
      visiting.delete(child.id);
      visited.add(child.id);
      ordered.push(child);
    }
  }
  visit(root);
  return ordered.reverse();
}

// Todos los importes son centavos. Mantener fracciones exactas hasta el total.
export function calculate(
  recipe: Recipe,
  product: Pick<ProductDto, 'portions' | 'packaging'>,
  order: Pick<QuoteDto, 'quantity' | 'price' | 'goal' | 'extra'>,
  catalog: StoredRecipe[] = [],
) {
  const ordered = dependencies(recipe, catalog);
  const { quantity, price, goal } = order;
  const demand = quantity * product.portions;
  const batches = Math.ceil(demand / recipe.portions);
  let numerator = BigInt(
    quantity * (product.packaging + (order.extra?.cost ?? 0)),
  );
  let denominator = 1n;
  let minutes = 0;
  const needs = new Map<string, number>();
  function produce(r: Recipe, count: number) {
    if (!Number.isSafeInteger(count) || count > 100000000)
      throw new BadRequestException(
        'Demasiadas tandas. Revisa las cantidades.',
      );
    minutes += (r.active + r.waiting) * count;
    const times = BigInt(count);
    numerator =
      numerator * 60n +
      denominator * times * BigInt(r.hourly * r.active + r.extras * 60);
    denominator *= 60n;
    for (const item of r.ingredients) {
      const pack = BigInt(item.size) * 100n;
      numerator =
        numerator * pack +
        requiredHundredths(item, count) * BigInt(item.cents) * denominator;
      denominator *= pack;
    }
    for (const line of r.components ?? [])
      needs.set(
        line.recipe,
        (needs.get(line.recipe) ?? 0) + line.quantity * count,
      );
  }
  produce(recipe, batches);
  const preparations = ordered
    .map((child) => {
      const required = needs.get(child.id)!;
      const count = Math.ceil(required / child.portions);
      produce(child, count);
      return {
        recipe: child,
        required,
        batches: count,
        spare: count * child.portions - required,
        minutes: (child.active + child.waiting) * count,
      };
    })
    .reverse();
  if (needs.size !== ordered.length)
    throw new BadRequestException('Faltan subrecetas para calcular.');
  const cost = Number((2n * numerator + denominator) / (2n * denominator));
  if (!Number.isSafeInteger(cost) || cost > 100_000_000_000)
    throw new BadRequestException('El costo supera el límite de cotización.');
  const sale = quantity * price;
  const divisor = BigInt(quantity * (100 - goal));
  const suggested = Number((BigInt(cost) * 100n + divisor - 1n) / divisor);
  return {
    roundedUsage: true,
    batches,
    spare: batches * recipe.portions - demand,
    minutes,
    cost,
    sale,
    profit: sale - cost,
    suggested,
    preparations,
  };
}

// Tandas completas sin empaque. La fracción de centavo se reconcilia en insumos.
export function batchCost(
  recipe: Recipe,
  catalog: StoredRecipe[] = [],
  quantity = recipe.portions,
) {
  return batchReview(recipe, catalog, quantity).totals;
}

export function batchReview(
  recipe: Recipe,
  catalog: StoredRecipe[],
  quantity = recipe.portions,
) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000)
    throw new BadRequestException('Indica de 1 a 10 000 porciones.');
  const { cost, minutes, preparations, batches } = calculate(
    recipe,
    { portions: 1, packaging: 0 },
    { quantity, price: 0, goal: 0 },
    catalog,
  );
  let active = 0,
    extras = 0,
    laborMinutes = 0;
  const production = [{ recipe, batches }, ...preparations];
  for (const { recipe: r, batches } of production) {
    active += r.active * batches;
    extras += r.extras * batches;
    laborMinutes += r.hourly * r.active * batches;
  }
  const labor = Math.round(laborMinutes / 60);
  return {
    totals: {
      cost,
      active,
      waiting: minutes - active,
      labor,
      extras,
      materials: cost - labor - extras,
    },
    preparations,
  };
}

// El descuento se redondea por porción antes de agrupar la presentación.
export function simulationTerms(
  q: Pick<QuoteDto, 'simulation' | 'offers' | 'quantity' | 'price'>,
  product: Pick<ProductDto, 'portions'>,
  recipe: Pick<StoredRecipe, 'id' | 'ingredients'>,
) {
  if (!q.simulation) return;
  const { list, discount } = q.simulation;
  const unit = Math.floor((list * (100 - discount) + 50) / 100);
  if (
    q.simulation.recipe !== recipe.id ||
    q.quantity * product.portions > 10000 ||
    q.price !== unit * product.portions ||
    q.offers.length !== recipe.ingredients.length ||
    recipe.ingredients.some((line, i) => line.id !== q.offers[i])
  )
    throw new BadRequestException(
      'Revisa la versión, las porciones y el precio de la simulación.',
    );
  return { recipe: recipe.id, list, discount };
}
