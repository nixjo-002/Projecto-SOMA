import { latest, numberField, type Product } from "./model";
import type { Lot } from "./inventory";

export function counterChoices(
  products: Product[],
  lots: Pick<Lot, "recipe" | "expiry" | "remaining">[],
  today: string,
) {
  const ready = new Map<string, number>();
  for (const lot of lots) {
    if (lot.recipe && (!lot.expiry || lot.expiry >= today))
      ready.set(lot.recipe, (ready.get(lot.recipe) ?? 0) + lot.remaining);
  }
  return latest(products)
    .map((product) => {
      const available = ready.get(product.recipe ?? "") ?? 0;
      return { product, available, units: Math.floor(available / product.portions) };
    })
    .sort((a, b) => Number(!!b.units) - Number(!!a.units));
}
export type Choice = ReturnType<typeof counterChoices>[number];
export function counterInput(
  choice: Choice,
  count: string,
  price: string,
  cost: string,
  method: "cash" | "transfer",
  version: number,
) {
  if (!choice.available && !cost.trim())
    throw new Error("Costo sin empaque obligatorio. Escribe cuánto te costó preparar un producto.");
  const quantity = numberField(count, "Cantidad", false, 1, 10000);
  if (choice.available && quantity > choice.units)
    throw new Error(
      "Solo puedes entregar " + choice.units + " con lo que tienes listo. Para preparar más, toma un pedido.",
    );
  return {
    version,
    product: choice.product.id,
    quantity,
    price: numberField(price, "Precio", true),
    method,
    ...(choice.available
      ? { source: "stock" }
      : { source: "external", unitCost: numberField(cost, "Costo sin empaque", true) }),
  };
}

export function counterTotal(count: string, price: string) {
  try {
    return numberField(count, "Cantidad", false, 1, 10000) * numberField(price, "Precio", true);
  } catch {
    return null;
  }
}
