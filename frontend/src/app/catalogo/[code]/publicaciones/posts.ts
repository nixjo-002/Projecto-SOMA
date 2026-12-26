import { priceOffer } from "@/lib/catalogOffer";
import type { Shop } from "../Store";

export const templates = ["food", "fashion", "craft", "services"] as const;
export type Template = (typeof templates)[number];
export function posterTemplate(value: unknown) {
  return templates.find((template) => template === value);
}
export type Post = {
  key: string;
  kind: "product" | "offer" | "news";
  title: string;
  lead: string;
  detail: string;
  photo?: string;
  anchor?: string;
};
const money = (price: number) => "$" + (price / 100).toFixed(2);
export function posts(shop: Shop): Post[] {
  const { items, offer, profile } = shop;
  const result: Post[] = [];
  const expiry = offer ? "Hasta " + offer.end.split("-").reverse().join("/") + " · Ecuador continental" : "";
  const prices = priceOffer(items, offer, {}, false);
  for (const item of prices) {
    const reduced = item.price !== item.listPrice;
    const product = {
      title: item.name,
      photo: item.pictured ? item.id : undefined,
      anchor: "#item-" + item.id,
    };
    result.push({
      ...product,
      key: item.id,
      kind: "product",
      lead: money(item.price),
      detail: reduced ? expiry : item.description?.trim() || item.category || "Pedidos en nuestra tienda",
    });
    if (!offer?.products.includes(item.id) || offer.kind === "combo") continue;
    const coupon = offer.kind === "coupon";
    const discounted = coupon ? priceOffer([item], offer, { [item.id]: 1 }, true)[0] : item;
    result.push({
      ...product,
      key: "promo-" + item.id,
      kind: "offer",
      lead: money(discounted.price) + " · " + offer.percent + " % " + (coupon ? "con cupón" : "de descuento"),
      detail: expiry,
      anchor: coupon ? "#oferta" : product.anchor,
    });
  }
  if (offer?.kind === "combo") {
    const bundle = items.filter((item) => offer.products.includes(item.id));
    if (bundle.length === offer.products.length && bundle.length >= 2) {
      const cart = Object.fromEntries(bundle.map((item) => [item.id, 1]));
      const total = priceOffer(bundle, offer, cart, false).reduce((sum, item) => sum + item.price, 0);
      result.push({
        key: "combo",
        kind: "offer",
        title:
          bundle.length === 2
            ? bundle.map((p) => p.name).join(" + ")
            : "Combo de " + bundle.length + " productos",
        lead: money(total) + " · " + offer.percent + " % en combo",
        detail: "Una unidad de cada producto. " + expiry,
        photo: profile?.cardImage,
        anchor: "#oferta",
      });
    }
  }
  const announcement = profile?.announcement?.trim();
  if (announcement)
    result.push({
      key: "news",
      kind: "news",
      title: announcement,
      lead: "Novedades",
      detail: profile?.tagline?.trim() || "Descubre nuestro catálogo",
      photo: profile?.cardImage,
    });
  profile?.sections?.forEach((section, i) => {
    if (section.kind !== "banner" || !section.refs[0] || !(section.title.trim() || section.text.trim()))
      return;
    result.push({
      key: "banner-" + i,
      anchor: "#section-" + i,
      kind: "news",
      title: section.title.trim() || section.text.trim(),
      lead: "Novedades",
      detail: (section.title.trim() && section.text.trim()) || "Descubre nuestro catálogo",
      photo: section.refs[0],
    });
  });
  return result;
}
export function postPath(post: Pick<Post, "key" | "anchor">, template?: Template) {
  return (
    "?post=" + encodeURIComponent(post.key) + (template ? "&template=" + template : "") + (post.anchor ?? "")
  );
}
