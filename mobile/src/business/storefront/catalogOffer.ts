export type Offer = { kind: "auto" | "coupon" | "combo"; percent: number; products: string[]; end: string };
export function priceOffer<T extends { id: string; price: number }>(
  items: T[],
  offer: Offer | undefined,
  cart: Record<string, number>,
  coupon: boolean,
) {
  const quantities = offer?.products.map((id) => cart[id]) ?? [];
  const qualifies =
    offer?.kind === "auto" ||
    (offer?.kind === "coupon" && coupon && quantities.some(Boolean)) ||
    (offer?.kind === "combo" && !!quantities[0] && new Set(quantities).size === 1);
  return items.map((item) => {
    const price =
      offer && qualifies && offer.products.includes(item.id)
        ? Math.round((item.price * (100 - offer.percent)) / 100)
        : item.price;
    return { ...item, price, listPrice: item.price };
  });
}
