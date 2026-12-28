import type { Quote, Recipe } from "./model";
import { grossAmount } from "./recipeDraft";

// Se redondea al centavo después de sumar todas las porciones vendidas.
export function portionCost(production: number, sold: number, produced: number) {
  const denominator = BigInt(produced);
  return Number((2n * BigInt(production) * BigInt(sold) + denominator) / (2n * denominator));
}

// Solo se reparte el costo de producción entre las porciones finales.
// Empaque y adicionales pertenecen íntegramente a las unidades del pedido.
export function quoteCosts(q: Quote) {
  const packaging = q.quantity * q.product.packaging;
  const extra = q.quantity * (q.extra?.cost ?? 0);
  const production = q.cost - packaging - extra;
  const sold = q.quantity * q.product.portions;
  const produced = sold + q.spare;
  const partial = q.spare > 0 && produced === q.batches * q.recipe.portions && production >= 0;
  const share = partial ? portionCost(production, sold, produced) : production;
  const cost = share + packaging + extra;
  const profit = q.sale - cost;
  const divisor = q.quantity * (100 - q.goal);
  const suggested = partial ? Math.ceil((cost * 100) / divisor) : q.suggested;
  return { packaging, extra, production, sold, produced, partial, share, cost, profit, suggested };
}

// Cada subreceta ya figura una sola vez en la cotización, aunque se use en varias capas.
function directCosts(recipe: Recipe, batches: number, rounded?: boolean) {
  const materials = recipe.ingredients.map((item) => {
    const quantity = rounded
      ? grossAmount(item.quantity, item.unit, item.waste, batches)
      : (item.quantity * batches * 100) / (100 - (item.waste ?? 0));
    return { item, quantity, cents: (item.cents * quantity) / item.size };
  });
  const labor = (recipe.hourly * recipe.active * batches) / 60;
  const services = recipe.extras * batches;
  const total = materials.reduce((sum, m) => sum + m.cents, labor + services);
  return { recipe, batches, materials, labor, services, total };
}

// Distribuye los centavos de presentación sin modificar el total guardado.
function reconcile(values: number[], total: number) {
  const amounts = values.map(Math.floor);
  const left = total - amounts.reduce((sum, v) => sum + v, 0);
  if (left < 0 || left > amounts.length) return null;
  const order = values.map((v, i) => ({ i, fraction: v - amounts[i] }));
  order.sort((a, b) => b.fraction - a.fraction);
  for (const { i } of order.slice(0, left)) amounts[i]++;
  return amounts;
}

export function preparationCosts(q: Quote) {
  const parts = (q.preparations ?? []).map((p) => ({
    ...directCosts(p.recipe, p.batches, q.roundedUsage),
    spare: p.spare,
    name: p.recipe.name,
  }));
  const root = directCosts(q.recipe, q.batches, q.roundedUsage);
  if (root.total || !parts.length) {
    const assembly = q.recipe.components?.some((c) => c.uses?.length);
    parts.push({
      ...root,
      spare: 0,
      name: !parts.length ? q.recipe.name : assembly ? "Montaje y decoración" : "Preparación final",
    });
  }
  const { production } = quoteCosts(q);
  if (Math.abs(parts.reduce((sum, p) => sum + p.total, 0) - production) > 0.5001) return [];
  const totals = reconcile(
    parts.map((p) => p.total),
    production,
  );
  if (!totals) return [];
  const lines = [];
  for (const [index, p] of parts.entries()) {
    const total = totals[index];
    const amounts = reconcile([...p.materials.map((m) => m.cents), p.labor, p.services], total);
    if (!amounts) return [];
    lines.push({
      ...p,
      total,
      labor: amounts[p.materials.length],
      services: amounts[p.materials.length + 1],
      materials: p.materials.map((m, i) => ({ ...m, cents: amounts[i] })),
    });
  }
  return lines;
}
