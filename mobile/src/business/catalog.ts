import { numberField, latest, type Product } from "./model";
export const themes = [
  { id: "miel", name: "Miel", use: "Tonos cálidos y tarjetas de producto para panadería y repostería." },
  { id: "bosque", name: "Bosque", use: "Portada botánica y lista compacta para productos naturales." },
  { id: "ebano", name: "Ébano", use: "Fotos en arco sobre fondo oscuro, con detalles dorados para pedidos especiales." },
  { id: "lino", name: "Lino", use: "Menú en filas con foto y precio juntos para comparar productos." },
  { id: "brasa", name: "Brasa", use: "Carta de alto contraste para restaurantes y comida por encargo." },
  { id: "estudio", name: "Estudio", use: "Tipografía expresiva y lista de servicios para profesionales." },
  { id: "costa", name: "Costa", use: "Azul marino y fondos claros para bienestar y decoración." },
  { id: "tinta", name: "Tinta", use: "Contrastes de color y títulos gráficos para ilustración y papelería." },
] as const;
export type Catalog = {
  slug?: string | null;
  profile?: Partial<Profile>;
  listings?: Record<string, Listing>;
  images?: Record<string, string>;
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
  variantGroup?: string | null;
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
  const chosen = new Set(selected);
  return [...current, ...products.filter((p) => chosen.has(p.id) && !ids.has(p.id))];
}

// Primero las revisiones publicadas en su orden, después el resto del catálogo.
export function orderedChoices(products: Product[], selected: string[]) {
  const options = choices(products, selected);
  const byId = new Map(options.map(product => [product.id, product]));
  const ordered: Product[] = [];
  for (const id of selected) {
    const product = byId.get(id);
    if (product && byId.delete(id)) ordered.push(product);
  }
  return ordered.concat([...byId.values()]);
}
export function toggleProduct(products: Product[], ids: string[], item: Product) {
  if (ids.includes(item.id)) return ids.filter((id) => id !== item.id);
  const older = products.find((p) => p.family === item.family && ids.includes(p.id));
  return older ? ids.map((id) => (id === older.id ? item.id : id)) : [...ids, item.id];
}

export function inquiryLabel(
  request: Pick<Inquiry, "variantGroup" | "product">,
  products: Pick<Product, "id" | "name">[],
) {
  const name = products.find((p) => p.id === request.product)?.name ?? "Producto";
  return request.variantGroup ? request.variantGroup + " · " + name : name;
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

export type Layout = "auto" | "grid" | "list";
export type StoreSection = {
  kind: "banner" | "carousel" | "featured" | "gallery";
  title: string;
  text: string;
  refs: string[];
};
export function sectionImages(profile: Partial<Profile>) {
  return profile.sections?.flatMap((block) => (block.kind === "featured" ? [] : block.refs)) ?? [];
}
export function completeSection(block: StoreSection, ids: string[]) {
  return (
    block.refs.length >= (block.kind === "carousel" ? 2 : 1) &&
    block.refs.length <= (block.kind === "banner" ? 1 : 6) &&
    new Set(block.refs).size === block.refs.length &&
    (block.kind !== "featured" || block.refs.every((id) => ids.includes(id)))
  );
}
export function moveEntry<T>(items: T[], index: number, step: number) {
  const next = items.slice();
  if (index < 0 || index >= items.length || index + step < 0 || index + step >= items.length) return next;
  next.splice(index + step, 0, ...next.splice(index, 1));
  return next;
}
export type Campaign = {
  kind: "auto" | "coupon" | "combo";
  products: string[];
  code: string;
  percent: number;
  margin: number;
  start: string;
  end: string;
};
export function checkCampaign(c: Campaign, ids: string[]) {
  if (c.percent < 1 || c.percent > 90 || c.margin < 0 || c.margin > 99)
    throw new StoreIssue(
      "campaign",
      "En Promociones, usa un descuento entre 1 y 90 % y un margen entre 0 y 99 %.",
    );
  if (c.kind === "coupon" && !/^[A-Z0-9-]{4,20}$/.test(c.code))
    throw new StoreIssue("campaign", "Usa un cupón de 4 a 20 letras, números o guiones.");
  if (!c.start || !c.end || c.start > c.end)
    throw new StoreIssue("campaign", "Revisa la vigencia en Promociones.");
  if (c.products.length < (c.kind === "combo" ? 2 : 1) || c.products.some((id) => !ids.includes(id)))
    throw new StoreIssue(
      "campaign",
      "En Promociones selecciona fichas actuales. Un combo necesita al menos dos productos.",
    );
}
export type Profile = {
  campaign?: Campaign;
  sections?: StoreSection[];
  logoId?: string;
  logoStyle?: "symbol" | "wide";
  logoBackground?: "plain" | "light" | "dark";
  announcement?: string;
  titleFont?: "auto" | "serif" | "sans";
  infoPosition?: "top" | "bottom";
  name: string;
  tagline: string;
  story: string;
  location: string;
  hours: string;
  whatsapp: string;
  instagram: string;
  desktop: Layout;
  mobile: Layout;
  cover?: string;
  mobileCover?: string;
  cardImage?: string;
};
type Listing = {
  variantGroup?: string;
  gallery?: string[];
  description: string;
  hiddenPhoto: boolean;
  price?: number;
  image?: string;
};
export type Line = Omit<Listing, "price"> & { price: string };
export const emptyLine: Line = { description: "", hiddenPhoto: false, price: "" };
export function editor(saved: Catalog | null) {
  const profile: Profile = {
    name: "",
    tagline: "",
    story: "",
    location: "",
    hours: "",
    whatsapp: "",
    instagram: "",
    desktop: "auto",
    mobile: "auto",
    ...saved?.profile,
  };
  const lines: Record<string, Line> = {};
  for (const [key, line] of Object.entries(saved?.listings ?? {})) {
    lines[key] = { ...line, price: line.price ? (line.price / 100).toFixed(2) : "" };
  }
  return { profile, lines };
}
export class StoreIssue extends Error {
  constructor(
    readonly step: "brand" | "sections" | "campaign",
    message: string,
  ) {
    super(message);
  }
}

export function webSettings(
  { profile, lines }: ReturnType<typeof editor>,
  ids: string[],
  products: Product[],
) {
  const variants = new Set<string>();
  for (const id of ids) {
    const group = lines[id]?.variantGroup?.trim().replace(/\s+/g, " ");
    if (!group) continue;
    const name = products
      .find((item) => item.id === id)
      ?.name.trim()
      .replace(/\s+/g, " ");
    const key = JSON.stringify([group, name]).normalize("NFC").toLowerCase();
    if (variants.has(key)) throw new Error("Cada variante necesita un nombre distinto en " + group + ".");
    variants.add(key);
  }
  if (profile.campaign) checkCampaign(profile.campaign, ids);
  if (profile.whatsapp && !/^[1-9]\d{6,14}$/.test(profile.whatsapp))
    throw new StoreIssue(
      "brand",
      "En Marca, revisa WhatsApp. Incluye el código de país y entre 7 y 15 dígitos.",
    );
  if (!/^[a-zA-Z0-9_.]{0,30}$/.test(profile.instagram))
    throw new StoreIssue("brand", "En Marca, indica solo el usuario de Instagram.");
  profile.sections?.forEach((block, i) => {
    if (!completeSection(block, ids))
      throw new StoreIssue(
        "sections",
        "Revisa la sección " +
          (i + 1) +
          " en Secciones. " +
          (block.kind === "carousel"
            ? "Elige al menos dos imágenes."
            : block.kind === "featured"
              ? "Selecciona productos del catálogo actual."
              : "Elige una imagen."),
      );
  });
  return {
    profile,
    listings: ids.map((product) => {
      const { price, description, hiddenPhoto, image, gallery } = lines[product] ?? emptyLine;
      return {
        product,
        variantGroup: lines[product]?.variantGroup?.trim().replace(/\s+/g, " ") || undefined,
        description,
        hiddenPhoto,
        image: hiddenPhoto ? undefined : image,
        gallery: hiddenPhoto || !gallery?.length ? undefined : gallery,
        price: price.trim()
          ? numberField(price, "Precio web de " + products.find((p) => p.id === product)?.name, true)
          : undefined,
      };
    }),
  };
}

export function logoSource(upload: string | undefined, stored?: string) {
  if (upload === undefined) return stored ? "data:image/webp;base64," + stored : "";
  if (!upload) return "";
  if (upload.startsWith("UklGR")) return "data:image/webp;base64," + upload;
  return "data:image/" + (upload.startsWith("iVBORw0KGgo") ? "png" : "jpeg") + ";base64," + upload;
}
export function checkAccent(value: string) {
  if (value && !/^#[0-9A-F]{6}$/i.test(value))
    throw new Error("Revisa el color en Diseño. Usa seis dígitos hexadecimales, por ejemplo #283C70.");
  return value;
}

export function suggestAddress(name: string) {
  const value = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, 32)
    .replace(/-$/, "");
  return validAddress(value) ? value : "";
}
export function validAddress(value: string) {
  return /^(?!vista$|borrador$)(?=.{3,32}$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
