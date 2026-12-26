import { money as formatMoney } from "../member/format";
export type Item = { id: string; name: string };
export type Offer = Item & {
  supplier: string;
  unit: string;
  size: number;
  cents: number;
  created_at: string;
};
export type Recipe = Item & {
  ingredients: (Omit<Offer, "created_at"> & { quantity: number })[];
  active: number;
  waiting: number;
  hourly: number;
  extras: number;
  steps: string;
  portions: number;
};
export type Product = Item & {
  recipe: string | null;
  portions: number;
  price: number;
  packaging: number;
  pictured: boolean;
};
export type Quote = {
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
  shop: Item;
  offers: Offer[];
  recipes: Recipe[];
  products: Product[];
  quotes: { id: string; created_at: string; snapshot: Quote }[];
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
export function offerLabel(o: Offer) {
  const scale = o.unit === "u" ? 1 : 1000;
  const unit = o.unit === "g" ? "kg" : o.unit === "ml" ? "L" : "unidad";
  return (
    o.supplier +
    " · " +
    money(o.cents) +
    " / " +
    o.size +
    " " +
    o.unit +
    " · " +
    money((o.cents * scale) / o.size) +
    " por " +
    unit
  );
}
