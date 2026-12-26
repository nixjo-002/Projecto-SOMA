import { latest, type Product } from "./model";
export type Catalog = {
  code: string;
  version: number;
  theme: "bosque" | "miel";
  intro: string;
  enabled: boolean;
  products: string[];
};
export type Inquiry = {
  id: string;
  product: string;
  name: string;
  phone: string;
  delivery: string;
  notes: string;
  price: number;
  quantity: number;
  quote: string | null;
};
export type Inbox = { catalog: Catalog | null; requests: Inquiry[] };

export function choices(products: Product[], selected: string[]) {
  const current = latest(products).filter((p) => p.recipe);
  const ids = new Set(current.map((p) => p.id));
  return [...current, ...products.filter((p) => selected.includes(p.id) && !ids.has(p.id))];
}
export function toggleProduct(products: Product[], ids: string[], item: Product) {
  if (ids.includes(item.id)) return ids.filter((id) => id !== item.id);
  const older = products.find((p) => p.family === item.family && ids.includes(p.id));
  return older ? ids.map((id) => (id === older.id ? item.id : id)) : [...ids, item.id];
}
