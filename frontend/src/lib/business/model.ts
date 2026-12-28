// Copia de mobile/src/business/model.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { money as formatMoney } from "./format";
export type Item = { id: string; name: string };
export type Offer = Item & {
  minimum?: number;
  purchaseDay?: string | null;
  recordedCents?: number | null;
  icon?: string | null;
  supplier: string;
  unit: string;
  size: number;
  cents: number;
  created_at: string;
};
export type Version = Item & { family: string; revision: number };
export type Stage = { kind: "active" | "waiting"; minutes: number; instruction: string };
export type CakeRole = "base" | "filling" | "finish" | "extra";
export type Component = {
  recipe: string;
  quantity: number;
  uses?: { role: CakeRole; quantity: number }[];
};
export type Recipe = Version & {
  requestId?:string;
  pictured?: boolean;
  stages?: Stage[];
  components: Component[];
  ingredients: (Omit<Offer, "created_at"> & { quantity: number; waste?: number })[];
  active: number;
  waiting: number;
  hourly: number;
  extras: number;
  steps: string;
  portions: number;
};
export type Product = Version & {
  stockOffer?: string | null;
  icon?: string | null;
  recipe: string | null;
  portions: number;
  price: number;
  packaging: number;
  pictured: boolean;
};
export type Quote = {
  client?: string;
  customer?: string;
  day?: string;
  notes?: string;
  reference?: boolean;
  extra?: { name: string; cost: number; charge: number };
  pricing?: { names: string[]; original: number; replacement: boolean };
  roundedUsage?: boolean;
  simulation?: { recipe: string; list: number; discount: number };
  shopping?: {
    items: {
      id: string;
      name: string;
      unit: string;
      size: number;
      supplier: string;
      packs: number;
      gross: number;
      cost: number;
    }[];
    total: number;
  };
  preparations?: { recipe: Recipe; required: number; batches: number; minutes: number; spare: number }[];
  product: Product;
  recipe: Recipe;
  price: number;
  quantity: number;
  goal: number;
  sale: number;
  cost: number;
  profit: number;
  batches: number;
  minutes: number;
  spare: number;
  suggested: number;
};
export type Workshop = {
  activity?: "preparations" | null;
  costDefaults?: import("./batchCosts").CostDefaults;
  cash?: import("./cash").Book;
  priceReview?: { id: string; quantity: number; cost: number; original: number }[];
  salePayments?: import("./sales").Payment[];
  localCatalog?: boolean;
  closedDays?: string[];
  stock: import("./inventory").Stock;
  purchases: Record<string, NonNullable<Quote["shopping"]> & { count: number }>;
  olderPlans: Record<string, Quote>;
  orders: import("./orders").Order[];
  customers: import("./orders").Customer[];
  shop: Item;
  identity?: import("./panelIdentity").PanelIdentity | null;
  catalogMark?: { logo: string; version: number } | null;
  offers: Offer[];
  recipes: Recipe[];
  products: Product[];
  moreQuotes?: boolean;
  quotes: { webRequest?: boolean; id: string; created_at: string; snapshot: Quote }[];
};
export const money = (cents: number) => formatMoney(cents / 100);
export const portions = (n: number) => (n === 1 ? "1 porción" : n + " porciones");
export function numberField(text: string, label: string, decimal = false, min = 1, max = 10000000) {
  const input = text.trim().replace(",", ".");
  const value = decimal ? Math.round(Number(input) * 100) : Number(input);
  if (!(decimal ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(input) || value < min || value > max)
    throw new Error(
      "Revisa «" +
        label +
        "». " +
        (decimal ? "Usa hasta dos decimales." : "Usa un número entero entre " + min + " y " + max + "."),
    );
  return value;
}
export function unitPrice(o: Pick<Offer, "unit" | "cents" | "size">) {
  const scale = o.unit === "u" ? 1 : 1000;
  const unit = o.unit === "g" ? "kg" : o.unit === "ml" ? "L" : "unidad";
  return money((o.cents * scale) / o.size) + " por " + unit;
}
export function offerLabel(o: Offer) {
  return o.supplier + " · " + money(o.cents) + " / " + o.size + " " + o.unit + " · " + unitPrice(o);
}

export function latest<T extends Version>(items: T[]) {
  const current = new Map<string, T>();
  for (const item of items) {
    if ((current.get(item.family)?.revision ?? 0) < item.revision) current.set(item.family, item);
  }
  return [...current.values()];
}
export function recipeName(recipes: Recipe[], id: string | null) {
  const recipe = recipes.find((r) => r.id === id);
  return recipe ? recipe.name + " · v" + recipe.revision : "Costo incompleto";
}
export function recipeChoices(recipes: Recipe[], selected: string, exclude?: string) {
  const current = latest(recipes);
  return recipes
    .filter((r) => r.family !== exclude && (r.id === selected || current.includes(r)))
    .map((r) => ({ key: r.id, label: r.name + " · v" + r.revision + " · " + portions(r.portions) }));
}

// El mínimo se redondea hacia arriba para cubrir la tanda al vender todas las unidades.
export function priceComparison(q: Pick<Quote, "price" | "cost" | "quantity" | "suggested" | "goal">) {
  const minimum = Math.ceil(q.cost / q.quantity);
  const values = [
    { label: "Cubrir el costo", value: minimum },
    { label: "Tu precio", value: q.price },
  ];
  if (q.goal > 0) values.push({ label: "Meta del " + q.goal + " %", value: q.suggested });
  const peak = Math.max(1, ...values.map((i) => i.value));
  const net = q.price * q.quantity - q.cost;
  return { bars: values.map((i) => ({ ...i, width: (100 * i.value) / peak })), netPerUnit: net / q.quantity };
}
