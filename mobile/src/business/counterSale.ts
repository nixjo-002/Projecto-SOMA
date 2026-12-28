import { latest, numberField, type Workshop, type Product, type Offer, offerLabel } from "./model";
import type { Lot } from "./inventory";
import { portionCost } from "./quoteCosts";

type RecipePrices = Pick<Workshop, "recipes" | "priceReview">;
export function manualRecipeCost(data: RecipePrices, p: Product, quantity = 1) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) return;
  if (!p.recipe || p.stockOffer) return;
  const recipe = data.recipes.find((r) => r.id === p.recipe);
  const estimate = data.priceReview?.find((r) => r.id === p.id);
  if (!recipe || !estimate || estimate.quantity < 1 || !recipe.portions) return;
  const portions = estimate.quantity * p.portions;
  const produced = Math.ceil(portions / recipe.portions) * recipe.portions;
  const preparation = estimate.cost - estimate.quantity * p.packaging;
  if (!Number.isSafeInteger(preparation) || preparation <= 0) return;
  const cost = portionCost(preparation, p.portions * quantity, produced);
  return cost > 0 ? cost : undefined;
}

type SaleLot = Pick<Lot, "remaining" | "expiry"> & Partial<Pick<Lot, "offer" | "recipe">>;

export function purchasedUnits(lots: SaleLot[], today: string) {
  const totals = new Map<string, number>();
  for (const l of lots)
    if (l.offer && (!l.expiry || l.expiry >= today)) {
      totals.set(l.offer, (totals.get(l.offer) ?? 0) + l.remaining);
    }
  for (const [key, value] of totals) totals.set(key, Math.floor(value / 100));
  return totals;
}

export function resaleOptions(offers: Offer[], lots: SaleLot[], today: string) {
  const stock = purchasedUnits(lots, today);
  return offers
    .filter((o) => o.unit === "u")
    .map((o) => ({
      key: o.id,
      label: o.name + " · " + (stock.get(o.id) ?? 0) + " disponibles · " + offerLabel(o),
      available: stock.get(o.id) ?? 0,
    }))
    .sort((a, b) => b.available - a.available);
}

export function counterChoices(products: Product[], lots: SaleLot[], today: string) {
  const purchased = purchasedUnits(lots, today);
  const ready = new Map<string, number>();
  for (const lot of lots) {
    if (lot.recipe && (!lot.expiry || lot.expiry >= today))
      ready.set(lot.recipe, (ready.get(lot.recipe) ?? 0) + lot.remaining);
  }
  return latest(products)
    .map((product) => {
      const available = product.stockOffer
        ? (purchased.get(product.stockOffer) ?? 0)
        : (ready.get(product.recipe ?? "") ?? 0);
      return { product, available, units: Math.floor(available / product.portions) };
    })
    .sort((a, b) => Number(!!b.units) - Number(!!a.units));
}
export type Choice = ReturnType<typeof counterChoices>[number] & {separate?:boolean};
export function madeSeparately(choice:Choice): Choice {
  if(!choice.product.recipe || choice.product.stockOffer) return choice;
  return {...choice,available:0,units:0,separate:true};
}
export function counterInput(
  choice: Choice,
  count: string,
  price: string,
  cost: string,
  method: "cash" | "transfer",
  version: number,
) {
  if (choice.product.stockOffer && !choice.units)
    throw new Error("No quedan unidades disponibles. Registra la compra antes de vender.");
  if (!choice.available && !cost.trim())
    throw new Error("Costo sin empaque obligatorio. Escribe cuánto te costó cada unidad.");
  const quantity = numberField(count, "Cantidad", false, 1, 10000);
  if (choice.available && quantity > choice.units)
    throw new Error(
      choice.product.stockOffer
        ? "Solo quedan " + choice.units + " unidades disponibles."
        : "Solo puedes entregar " +
            choice.units +
            " con lo que tienes listo. Para preparar más, toma un pedido.",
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

export type Line = { choice: Choice; quantity: number; price: number; unitCost?: number; fromRecipe?: boolean };
export function saleCostDraft(estimate: number | undefined, prior?: Line) {
  const cents = prior?.unitCost ?? estimate;
  return {
    fromRecipe: estimate !== undefined && (!prior || (!!prior.fromRecipe && prior.unitCost === estimate)),
    value: cents === undefined ? "" : (cents / 100).toFixed(2),
  };
}

export type LineDraft = { count: string; price: string; cost: string; fromRecipe: boolean };

export function saleLineDraft(
  choice: Choice,
  drafts: ReadonlyMap<string, LineDraft>,
  estimate?: number,
  prior?: Line,
): LineDraft {
  const previous = drafts.get(choice.product.id);
  const cost = saleCostDraft(estimate, prior);
  return {
    count: previous?.count ?? String(prior?.quantity ?? 1),
    price: previous?.price ?? ((prior?.price ?? choice.product.price) / 100).toFixed(2),
    cost: choice.available ? "" : previous?.cost ?? cost.value,
    fromRecipe: !choice.available && (previous?.fromRecipe ?? cost.fromRecipe),
  };
}

export function capacity(choice: Choice, cart: Line[]) {
  if (!choice.available) return choice.product.stockOffer ? 0 : 10000;
  const used = cart.reduce(
    (sum, line) =>
      sum +
      (line.choice.available && line.choice.product.id !== choice.product.id &&
      (choice.product.stockOffer
        ? line.choice.product.stockOffer === choice.product.stockOffer
        : line.choice.product.recipe === choice.product.recipe)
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
export function cartItems(cart: Line[], data?: RecipePrices) {
  return cart.map(({ choice, quantity, price, unitCost, fromRecipe }) => ({
    product: choice.product.id,
    quantity,
    price,
    ...(choice.available || choice.product.stockOffer
      ? { source: "stock", unitCost: undefined }
      : {
          source: "external",
          unitCost,
          ...(fromRecipe && data && { recipeTotal: manualRecipeCost(data, choice.product, quantity) }),
          ...(choice.separate && { separate: true }),
        }),
  }));
}

export function directBalance(count: string, price: string, cost: string, packaging: number, recipeTotal?: number) {
  const sale = counterTotal(count, price);
  if (sale === null) return null;
  try {
    const units = numberField(count, "Cantidad", false, 1, 10000);
    const totalCost = (recipeTotal ?? units * numberField(cost, "Costo sin empaque", true)) + units * packaging;
    if (!Number.isSafeInteger(totalCost) || totalCost > 100000000000) return null;
    return { sale, totalCost, profit: sale - totalCost };
  } catch {
    return null;
  }
}
