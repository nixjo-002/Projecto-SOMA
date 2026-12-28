import { unusedQuotes } from "./orders";
import { numberField, latest, type Product, type Recipe } from "./model";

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

export function quoteChoices(products: Product[], hasRecipes: boolean) {
  return latest(products)
    .filter((p) => !p.stockOffer && (p.recipe || hasRecipes))
    .sort((a, b) => Number(!!b.recipe) - Number(!!a.recipe));
}

export function quoteEntry(product: Product, forOrder = false) {
  return product.recipe
    ? { kind: "quote" as const, product, forOrder }
    : { kind: "link" as const, product, forOrder, quoteAfterLink: true };
}

export function quoteTotals(quantity: string, price: string, packaging: number, charge = "") {
  try {
    const count = numberField(quantity, "Cantidad", false, 1, 10000);
    const unit = numberField(price, "Precio", true, 1) + numberField(charge || "0", "Adicional", true, 0);
    return { count, unit, sale: unit * count, packaging: packaging * count };
  } catch {
    return null;
  }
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
  data: Pick<import("./model").Workshop, "products" | "orders" | "quotes" | "recipes" | "moreQuotes">,
) {
  const products = quotable(data.products);
  const quotes = unusedQuotes(data);
  if (products.length || quotes.length || data.moreQuotes) {
    return {
      kind: "order" as const,
      label: "Nuevo pedido",
      help:
        products.length && (quotes.length || data.moreQuotes)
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
  if (latest(data.products).some((p) => !p.stockOffer))
    return {
      kind: "link" as const,
      label: "Vincular receta y cotizar",
      help: "Elige el producto y la receta que usas para prepararlo. Después podrás calcular el pedido.",
    };
  return {
    kind: "product" as const,
    label: "Crear mi primer producto",
    help: "Ya tienes una receta. Elige cómo la vendes y a qué precio.",
  };
}

// Las opciones rápidas siempre dividen una tanda sin sobrantes.
export function preparationFormats(yieldCount: number, batchCost?: number) {
  return formats(yieldCount).map(({ key, label }) => {
    const size = Number(key);
    const units = yieldCount / size;
    return {
      key,
      title: units === 1 ? "Preparación completa" : size === 1 ? "Por porción" : label,
      detail: units === 1
        ? "1 producto de " + yieldCount + (yieldCount === 1 ? " porción" : " porciones")
        : size === 1 ? units + " porciones individuales" : units + " cajas por tanda",
      minimum: batchCost === undefined ? undefined : Math.ceil(batchCost / units),
    };
  });
}

// Se conserva solo mientras está abierto el editor de este producto.
export function presentationDrafts() {
  const prices = new Map<string, { price: string; packaging: string }>();
  return (current: Record<string, string>, next: Record<string, string>) => {
    if (current.portions && current.recipe) {
      prices.set(current.recipe + "/" + current.portions, {
        price: current.price,
        packaging: current.packaging,
      });
    }
    return prices.get(next.recipe + "/" + next.portions) ?? { price: "", packaging: "0.00" };
  };
}

// En la primera venta se puede abrir la receta directamente si es el único camino disponible.
export function firstProductStep(
  activity: import("./model").Workshop["activity"],
  manualProducts: boolean | undefined,
  recipeCount: number,
) {
  if (activity !== "preparations" || manualProducts) return "choose";
  return recipeCount ? "product" : "recipe";
}
