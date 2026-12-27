import { unusedQuotes } from "./orders";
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
        : formats(recipe.portions).some((f) => f.key === amount && +amount < recipe.portions)
          ? " · caja de " + Number(amount)
          : " · " + Number(amount) + " porciones";
  return recipe.name.slice(0, 90 - suffix.length).trimEnd() + suffix;
}

export function saleUnit(product: Pick<Product, "name" | "portions">) {
  if (/\bcajas?\b/i.test(product.name)) return { one: "caja", many: "cajas", article: "Una" };
  return product.portions === 1
    ? { one: "unidad", many: "unidades", article: "Una" }
    : { one: "producto", many: "productos", article: "Un" };
}

export function orderEntry(
  data: Pick<import("./model").Workshop, "products" | "orders" | "quotes" | "recipes">,
) {
  const products = quotable(data.products);
  const quotes = unusedQuotes(data);
  if (products.length || quotes.length) {
    return {
      kind: "order" as const,
      label: "Nuevo pedido",
      help:
        products.length && quotes.length
          ? "Elige un producto o usa una cotización guardada."
          : products.length
            ? "Elige un producto y escribe cuántos te pidieron."
            : "Elige una cotización guardada.",
    };
  }
  if (!data.recipes.length)
    return {
      kind: "recipe" as const,
      label: "Crear mi primera receta",
      help: "Empieza con lo que preparas y cuánto te cuesta. Después podrás ofrecerlo por unidad o en cajas.",
    };
  if (data.products.length)
    return {
      kind: "link" as const,
      label: "Ver productos",
      help: "Elige un producto y pulsa «Vincular receta» para poder calcular el costo del pedido.",
    };
  return {
    kind: "product" as const,
    label: "Crear mi primer producto",
    help: "Ya tienes una receta. Elige cómo la vendes y a qué precio.",
  };
}
