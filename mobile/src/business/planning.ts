import { latest, type Workshop, type Offer } from "./model";
import { supplyAlerts, type Report } from "./insights";

export function breakEven(
  r: Pick<Report, "measured" | "profit" | "losses" | "cancelledCost">,
  fixed: number,
) {
  const expenses = fixed + r.losses + r.cancelledCost;
  if (r.profit <= 0 || !r.measured) return null;
  const target = Number((BigInt(expenses) * BigInt(r.measured) + BigInt(r.profit) - 1n) / BigInt(r.profit));
  if (!Number.isSafeInteger(target)) return null;
  return { target, remaining: Math.max(0, target - r.measured), balance: r.profit - expenses };
}

export function review(data: Pick<Workshop, "products" | "priceReview">, goal: number) {
  const products = latest(data.products);
  const estimates = new Map(data.priceReview?.map((i) => [i.id, i]));
  const lines = products
    .flatMap((p) => {
      const item = estimates.get(p.id);
      if (!item) return [];
      const sale = item.quantity * p.price;
      const suggested = Math.ceil((item.cost * 100) / (item.quantity * (100 - goal)));
      return [{ ...item, product: p, sale, profit: sale - item.cost, suggested }];
    })
    .sort((a, b) => a.profit / a.sale - b.profit / b.sale);
  return { lines, missing: products.length - lines.length };
}

export function bestPack(offers: Offer[], name: string, unit: string, amount: number) {
  const current = new Map<string, Offer>();
  for (const o of offers) {
    if (o.name.toLowerCase() !== name.toLowerCase() || o.unit !== unit) continue;
    const key = JSON.stringify([o.supplier.toLowerCase(), o.size]);
    const prior = current.get(key);
    if (!prior || prior.created_at < o.created_at) current.set(key, o);
  }
  return [...current.values()]
    .map((o) => {
      const packs = Math.ceil(amount / o.size);
      return { ...o, packs, total: packs * o.cents };
    })
    .sort((a, b) => a.total - b.total || a.size * a.packs - b.size * b.packs)[0];
}

export function weekly(data: Pick<Workshop, "orders" | "stock" | "purchases" | "offers">, today: string) {
  const end = new Date(Date.parse(today + "T00:00:00Z") + 6 * 86400000).toISOString().slice(0, 10);
  const work = data.orders
    .filter((o) => o.status === "confirmed" && o.starts.slice(0, 10) <= end)
    .sort((a, b) => a.starts.localeCompare(b.starts));
  const items = supplyAlerts(data)
    .filter((i) => i.date <= end)
    .map((i) => {
      const best = bestPack(data.offers, i.name, i.unit, i.size * i.packs);
      return { ...i, best };
    });
  return { end, work, items, total: items.reduce((sum, i) => sum + i.cost, 0) };
}
