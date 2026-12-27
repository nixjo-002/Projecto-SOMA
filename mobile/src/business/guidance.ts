import { latest, type Product, type Recipe } from "./model";

export type NextStep = { kind: "product" | "quote"; id: string };

export function afterSave(next: NextStep, data: { recipes: Recipe[]; products: Product[] }) {
  if (next.kind === "product") {
    const r = data.recipes.find((r) => r.id === next.id);
    return r ? { kind: "product" as const, recipe: r.id } : null;
  }
  const product = data.products.find((p) => p.id === next.id);
  return product?.recipe ? { kind: "quote" as const, product } : null;
}

export function quotable(products: Product[]) {
  return latest(products).filter((p) => !!p.recipe);
}

export function packSizes(unit: string) {
  if (unit === "u")
    return [
      ["6", "6 unidades"],
      ["12", "Docena"],
      ["30", "30 unidades"],
    ];
  return ["250", "500", "1000"].map((size) => [
    size,
    size === "1000" ? (unit === "g" ? "1 kg" : "1 litro") : size + " " + unit,
  ]);
}

export function formats(yieldCount: number) {
  return [
    ...new Set([1, ...[4, 6, 12].filter((n) => n < yieldCount && yieldCount % n === 0), yieldCount]),
  ].map((n) => ({
    key: String(n),
    label: n === 1 ? "Individual" : n === yieldCount ? "Tanda entera" : "Caja de " + n,
  }));
}

export function orderSize(quantity: string, portions: number, yieldCount: number) {
  if (!/^\d+$/.test(quantity) || +quantity < 1 || +quantity > 10000) return null;
  const needed = +quantity * portions;
  const batches = Math.ceil(needed / yieldCount);
  return { needed, batches, spare: batches * yieldCount - needed };
}

export function recipeShelf(recipes: Recipe[], products: Product[]) {
  const groups = new Map<string, Product[]>();
  for (const product of quotable(products)) {
    const id = product.recipe!;
    const row = groups.get(id) ?? [];
    row.push(product);
    groups.set(id, row);
  }
  return latest(recipes).map((recipe) => ({ recipe, products: groups.get(recipe.id) ?? [] }));
}

export function presentationName(recipe: Recipe | undefined, amount: string) {
  if (!recipe) return "";
  const suffix =
    !/^\d+$/.test(amount) || +amount < 1 || (recipe.portions === 1 && +amount === 1)
      ? ""
      : +amount === 1
        ? " · individual"
        : " · " + Number(amount) + " porciones";
  return recipe.name.slice(0, 90 - suffix.length).trimEnd() + suffix;
}
