// Copia de mobile/src/business/quotePlan.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { discountedUnit, listPrice } from "./simulation";
import { latest, type Product, type Recipe } from "./model";

export type SalePlan = {
  count: number;
  list: number;
  unit: number;
  discount: number;
  goal: number;
  profit: number;
};

export function presentations(products: Product[], recipe: string, plan: SalePlan) {
  return latest(products)
    .filter((p) => p.recipe === recipe)
    .map((product) => {
      const price = plan.unit * product.portions;
      const reason =
        plan.count % product.portions !== 0
          ? "Necesitas un múltiplo de " + product.portions + " porciones."
          : price > 10000000
            ? "El precio por producto supera $100,000.00."
            : null;
      return { product, reason, price, quantity: reason ? 0 : plan.count / product.portions };
    });
}

export function quoteRequest(recipe: Recipe, product: Product, plan: SalePlan) {
  const option = presentations([product], recipe.id, plan)[0];
  if (!option || option.reason) throw new Error("El producto no corresponde a esta simulación.");
  return {
    product: product.id,
    quantity: option.quantity,
    price: option.price,
    goal: plan.goal,
    offers: recipe.ingredients.map((line) => line.id),
    simulation: { recipe: recipe.id, list: plan.list, discount: plan.discount },
  };
}

export function withPackaging(plan: SalePlan, cost: number, perProduct: number): SalePlan | undefined {
  const list = listPrice(cost, plan.count, plan.discount, plan.goal);
  const unit = discountedUnit(list, plan.discount);
  if (list > 10000000 || unit * perProduct > 10000000 || unit <= plan.unit) return;
  return { ...plan, list, unit };
}
