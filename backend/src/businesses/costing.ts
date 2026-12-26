import { BadRequestException } from '@nestjs/common';
import type {
  OfferDto,
  RecipeDto,
  ProductDto,
  QuoteDto,
} from './dto/business.dto';

export type Ingredient = OfferDto & { id: string; quantity: number };
export type Recipe = Omit<RecipeDto, 'ingredients'> & {
  ingredients: Ingredient[];
};

// Acumular fracciones de centavo exactas hasta el total del pedido.
export function calculate(
  recipe: Recipe,
  product: Pick<ProductDto, 'portions' | 'packaging'>,
  order: Pick<QuoteDto, 'quantity' | 'price' | 'goal'>,
) {
  const { quantity, price, goal } = order;
  const demand = quantity * product.portions;
  const batches = Math.ceil(demand / recipe.portions);
  let numerator = BigInt(recipe.hourly * recipe.active + recipe.extras * 60);
  let denominator = 60n;
  for (const item of recipe.ingredients) {
    numerator =
      numerator * BigInt(item.size) +
      BigInt(item.quantity * item.cents) * denominator;
    denominator *= BigInt(item.size);
  }
  const total =
    numerator * BigInt(batches) +
    BigInt(quantity * product.packaging) * denominator;
  const cost = Number((2n * total + denominator) / (2n * denominator));
  if (!Number.isSafeInteger(cost) || cost > 100_000_000_000)
    throw new BadRequestException('El costo supera el límite de cotización.');
  const sale = quantity * price;
  const divisor = BigInt(quantity * (100 - goal));
  const suggested = Number((BigInt(cost) * 100n + divisor - 1n) / divisor);
  return {
    batches,
    spare: batches * recipe.portions - demand,
    minutes: batches * (recipe.active + recipe.waiting),
    cost,
    sale,
    profit: sale - cost,
    suggested,
  };
}
