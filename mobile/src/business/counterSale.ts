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
    throw new Error("Costo sin empaque obligatorio. Escribe cuánto te costó cada unidad.");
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
      ? { source: "stock", unitCost: undefined }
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

export type Line = { choice: Choice; quantity: number; price: number; unitCost?: number };
export function capacity(choice: Choice, cart: Line[]) {
  if (!choice.available) return 10000;
  const used = cart.reduce(
    (sum, line) =>
      sum +
      (line.choice.product.id !== choice.product.id && line.choice.product.recipe === choice.product.recipe
        ? line.quantity * line.choice.product.portions
        : 0),
    0,
  );
  return Math.max(0, Math.min(10000, Math.floor((choice.available - used) / choice.product.portions)));
}
export function putLine(cart: Line[], line: Line) {
  const index = cart.findIndex((l) => l.choice.product.id === line.choice.product.id);
  if (line.quantity === 0) return cart.filter((_, i) => i !== index);
  if (index < 0 && cart.length >= 30)
    throw new Error("Puedes cobrar hasta 30 productos distintos en una venta.");
  if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > capacity(line.choice, cart))
    throw new Error("Revisa la cantidad disponible para esta presentación.");
  return index < 0 ? [...cart, line] : cart.map((l, i) => (i === index ? line : l));
}
export function cartItems(cart: Line[]) {
  return cart.map(({ choice, quantity, price, unitCost }) => ({
    product: choice.product.id,
    quantity,
    price,
    ...(choice.available ? { source: "stock", unitCost: undefined } : { source: "external", unitCost }),
  }));
}

export function directBalance(count: string, price: string, cost: string, packaging: number) {
  const sale = counterTotal(count, price);
  if (sale === null) return null;
  try {
    const units = numberField(count, "Cantidad", false, 1, 10000);
    const totalCost = units * (numberField(cost, "Costo sin empaque", true) + packaging);
    if (!Number.isSafeInteger(totalCost) || totalCost > 100000000000) return null;
    return { sale, totalCost, profit: sale - totalCost };
  } catch {
    return null;
  }
}
