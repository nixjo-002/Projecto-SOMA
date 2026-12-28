// Copia de mobile/src/business/planning.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones y los literales 1n → BigInt(1): la web compila para ES2017).
import { offerHistory, supplyKey, type PriceLine } from "./offerHistory";
import { latest, type Workshop, type Offer } from "./model";
import { supplyAlerts, type Report } from "./insights";

export function monthlyResult(
  r: Pick<Report, "profit" | "losses" | "cancelledCost" | "commercial">,
  expenses: number,
) {
  return r.profit - expenses - r.losses - r.cancelledCost - (r.commercial ?? 0);
}

export function breakEven(
  r: Pick<Report, "measured" | "profit" | "losses" | "cancelledCost" | "commercial">,
  fixed: number,
) {
  const expenses = fixed + r.losses + r.cancelledCost + (r.commercial ?? 0);
  if (r.profit <= 0 || !r.measured) return null;
  const target = Number((BigInt(expenses) * BigInt(r.measured) + BigInt(r.profit) - BigInt(1)) / BigInt(r.profit));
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

export function priceIndex(offers: Offer[]) {
  return new Map(offerHistory(offers).map((group) => [group.key, group.lines]));
}

export function comparePacks(lines: PriceLine[], amount: number) {
  const needed = Math.round(amount * 100);
  return lines
    .map(({ current, previous }) => {
      const packs = Math.ceil(needed / (current.size * 100));
      return {
        ...current,
        previous: previous[0],
        packs,
        total: packs * current.cents,
        surplus: (packs * current.size * 100 - needed) / 100,
      };
    })
    .sort((a, b) => a.total - b.total || a.surplus - b.surplus);
}

export function bestPack(offers: Offer[], name: string, unit: string, amount: number) {
  return comparePacks(priceIndex(offers).get(supplyKey(name, unit)) ?? [], amount)[0];
}

// El lote debe seguir vinculado a la oferta de la receta, aunque cambie su precio.
export function purchaseForRun(offers: Offer[], offer: Offer, shortage: number) {
  const lines = priceIndex(offers).get(supplyKey(offer.name, offer.unit)) ?? [];
  const match = lines.find(
    ({ current }) =>
      current.size === offer.size && current.supplier.toLowerCase() === offer.supplier.toLowerCase(),
  );
  const [planned] = comparePacks([match ?? { current: offer, previous: [] }], shortage);
  return { id: offer.id, packs: planned.packs, cents: planned.cents };
}

export function purchaseOptions(
  index: ReturnType<typeof priceIndex>,
  item: ReturnType<typeof supplyAlerts>[number],
) {
  const choices = comparePacks(index.get(supplyKey(item.name, item.unit)) ?? [], item.shortage);
  const planned = choices.find(
    (o) => o.supplier.toLowerCase() === item.supplier.toLowerCase() && o.size === item.size,
  );
  return { ...item, choices, planned, estimate: planned?.total ?? item.cost };
}

export function weekly(data: Pick<Workshop, "orders" | "stock" | "purchases" | "offers">, today: string) {
  const end = new Date(Date.parse(today + "T00:00:00Z") + 6 * 86400000).toISOString().slice(0, 10);
  const work = data.orders
    .filter((o) => o.status === "confirmed" && o.starts.slice(0, 10) <= end)
    .sort((a, b) => a.starts.localeCompare(b.starts));
  const index = priceIndex(data.offers);
  const items = supplyAlerts(data)
    .filter((i) => i.date <= end)
    .map((i) => {
      const best = comparePacks(index.get(supplyKey(i.name, i.unit)) ?? [], i.shortage)[0];
      return { ...i, best };
    });
  return { end, work, items, total: items.reduce((sum, i) => sum + i.cost, 0) };
}
