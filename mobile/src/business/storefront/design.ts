import { catalogColor } from "./catalogColor";
import type { Catalog } from "../catalog";
import type { previewShop } from "../draftShop";
export type Shop = ReturnType<typeof previewShop>;
export type Item = Shop["items"][number];
const themes = {
  miel: ["#fff8eb", "#422315", "#903917", "#f6e1bd", 24],
  bosque: ["#f5f7ee", "#13372c", "#195640", "#dae7ca", 16],
  ebano: ["#181715", "#f6e9d6", "#804b27", "#342f2a", 0],
  lino: ["#faf8f5", "#352a2a", "#733f47", "#ebddd6", 2],
  brasa: ["#fff1d2", "#30160e", "#a4250d", "#ffdb92", 12],
  estudio: ["#f6f5ff", "#191834", "#3930b8", "#dcd9ff", 0],
  costa: ["#f8faf5", "#123957", "#075667", "#d2eae6", 32],
  tinta: ["#fffdf4", "#251931", "#632794", "#f4dfff", 4],
} as const satisfies Record<Catalog["theme"], readonly [string, string, string, string, number]>;
const titles: Record<Catalog["theme"], string> = {
  miel: "Menú",
  lino: "Menú",
  ebano: "Menú",
  bosque: "El catálogo",
  costa: "La tienda",
  brasa: "La carta",
  tinta: "Ediciones",
  estudio: "Servicios",
};
export function design(shop: Shop, desktop: boolean) {
  const [bg, ink, color, wash, radius] = themes[shop.theme];
  const p = shop.profile;
  const layout = desktop ? p.desktop : p.mobile;
  const list =
    layout === "list" || (layout === "auto" && ["lino", "brasa", "bosque", "estudio"].includes(shop.theme));
  const bakery = ["miel", "lino", "ebano"].includes(shop.theme);
  const cover = desktop ? p.cover || p.mobileCover : p.mobileCover || p.cover;
  const automatic = layout === "auto";
  const beside = automatic && (shop.theme === "lino" || shop.theme === "brasa");
  const columns = desktop ? (list ? (beside ? 2 : 1) : layout === "grid" ? 4 : 3) : list ? 1 : 2;
  const brand = shop.accent || color;
  return {
    bg,
    ink,
    brand,
    accent: catalogColor(brand)["--accent"] ?? color,
    wash,
    radius,
    paper: shop.theme === "ebano" ? "#252320" : "#fffdf8",
    serif:
      p.titleFont === "serif" ||
      (p.titleFont !== "sans" && ["miel", "lino", "ebano", "costa"].includes(shop.theme)),
    cover,
    bakery,
    compact: bakery && !cover,
    title: titles[shop.theme],
    sidePhoto: beside ? (shop.theme === "lino" ? (desktop ? 0.43 : 0.38) : 0.3) : 0,
    photoRatio: desktop && bakery && !list ? (shop.theme === "ebano" ? 1.12 : 1.45) : 1,
    list,
    columns,
  };
}
export function rgba(values: number[]) {
  const pixels = new Uint8ClampedArray(values.length * 4);
  values.forEach((argb, index) => {
    const start = index * 4;
    pixels[start] = (argb >>> 16) & 255;
    pixels[start + 1] = (argb >>> 8) & 255;
    pixels[start + 2] = argb & 255;
    pixels[start + 3] = argb >>> 24;
  });
  return pixels;
}

export function searchTerm(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function featuredItem<T extends { pictured: boolean }>(
  items: T[],
  cover: string | undefined,
  bakery: boolean,
) {
  if (cover || bakery) return undefined;
  return items.find((i) => i.pictured) ?? items[0];
}
