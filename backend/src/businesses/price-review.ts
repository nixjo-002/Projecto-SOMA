import { BadRequestException } from '@nestjs/common';
import { calculate, type StoredRecipe, type Ingredient } from './costing';

type Product = {
  id: string;
  family: string;
  revision: number;
  recipe: string | null;
  portions: number;
  packaging: number;
  price: number;
};
export type Offer = Omit<Ingredient, 'quantity' | 'waste'> & {
  created_at: Date;
};
const key = (o: Omit<Offer, 'created_at'>) =>
  JSON.stringify([
    o.name.toLowerCase(),
    o.unit,
    o.supplier.toLowerCase(),
    o.size,
  ]);

// Simular reposición con la última oferta de la misma presentación y proveedor.
export function priceReview(
  products: Product[],
  recipes: StoredRecipe[],
  offers: Offer[],
) {
  const current = new Map<string, Product>();
  for (const p of products)
    if ((current.get(p.family)?.revision ?? 0) < p.revision)
      current.set(p.family, p);
  const updated = replacementRecipes(recipes, offers);
  const estimates = [];
  for (const p of current.values()) {
    const idx = recipes.findIndex((r) => r.id === p.recipe);
    if (idx < 0) continue;
    const quantity = Math.max(
      1,
      Math.floor(recipes[idx].portions / p.portions),
    );
    const order = { quantity, price: p.price, goal: 0 };
    try {
      const original = calculate(recipes[idx], p, order, recipes);
      const replacement = calculate(updated[idx], p, order, updated);
      estimates.push({
        id: p.id,
        quantity,
        original: original.cost,
        cost: replacement.cost,
      });
    } catch (e) {
      if (!(e instanceof BadRequestException)) throw e;
      // Una receta fuera de límites no debe impedir abrir el negocio.
    }
  }
  return estimates;
}

export function replacementRecipes(recipes: StoredRecipe[], offers: Offer[]) {
  const prices = new Map<string, Offer>();
  for (const o of offers) {
    const k = key(o);
    const prior = prices.get(k);
    if (!prior || prior.created_at < o.created_at) prices.set(k, o);
  }
  return recipes.map((r) => ({
    ...r,
    ingredients: r.ingredients.map((i) => ({
      ...i,
      cents: prices.get(key(i))?.cents ?? i.cents,
    })),
  }));
}
