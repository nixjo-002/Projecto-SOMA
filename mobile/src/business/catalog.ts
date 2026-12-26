import { latest, type Product } from "./model";
export const themes = [
  { id: "miel", name: "Miel", use: "Tonos cálidos y tarjetas de producto para panadería y repostería." },
  { id: "bosque", name: "Bosque", use: "Portada botánica y lista compacta para productos naturales." },
  { id: "ebano", name: "Ébano", use: "Fondo oscuro y detalles dorados para joyería y piezas de autor." },
  { id: "lino", name: "Lino", use: "Fotografías verticales y composición editorial para moda y artesanía." },
  { id: "brasa", name: "Brasa", use: "Carta de alto contraste para restaurantes y comida por encargo." },
  { id: "estudio", name: "Estudio", use: "Tipografía expresiva y lista de servicios para profesionales." },
] as const;
export type Catalog = {
  accent: string;
  logo: string;
  closed: string[];
  categories: Record<string, string>;
  code: string;
  version: number;
  theme: (typeof themes)[number]["id"];
  intro: string;
  enabled: boolean;
  products: string[];
};
export type Inquiry = {
  cart?: string | null;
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

export function groupRequests(requests: Inquiry[]) {
  const groups = new Map<string, Inquiry[]>();
  for (const r of requests) {
    const key = r.cart ?? r.id;
    const group = groups.get(key) ?? [];
    group.push(r);
    groups.set(key, group);
  }
  return Array.from(groups, ([id, items]) => ({
    id,
    items,
    total: items.reduce((n, i) => n + i.price * i.quantity, 0),
  }));
}
