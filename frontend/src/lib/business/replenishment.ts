// Copia de mobile/src/business/replenishment.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { stockId, stockQueue, type Lot } from "./inventory";
import type { Workshop } from "./model";
import { pending, type SupplyOrder } from "./supplyOrders";

export function horizon(today: string) {
  return new Date(Date.parse(today + "T00:00:00Z") + 6 * 86400000).toISOString().slice(0, 10);
}
export function expired(lot: Lot, today: string) {
  return !!lot.expiry && lot.expiry < today;
}
export function replenishment(
  { stock, offers, purchases }: Pick<Workshop, "stock" | "offers" | "purchases">,
  today: string,
) {
  const end = horizon(today);
  const take = stockQueue(stock);
  const available = new Map<string, number>();
  for (const l of stock.lots)
    if (l.offer && !expired(l, today)) {
      const id = stockId(stock, l.offer);
      available.set(id, (available.get(id) ?? 0) + l.remaining);
    }
  const confirmed = new Map<string, number>();
  const firstGap = new Map<string, string>();
  const missing = new Map<string, number>();
  for (const day of Object.keys(purchases).sort()) {
    if (day > end) break;
    for (const item of purchases[day].items) {
      const id = stockId(stock, item.id);
      const amount = Math.round(item.gross * 100);
      confirmed.set(id, (confirmed.get(id) ?? 0) + amount);
      const date = day < today ? today : day;
      const deficit = take(id, date, amount);
      if (deficit && !firstGap.has(id)) firstGap.set(id, date);
      missing.set(id, (missing.get(id) ?? 0) + deficit);
    }
  }
  const inbound = new Map<string, SupplyOrder[]>();
  for (const order of stock.supplies ?? []) {
    if (!pending(order)) continue;
    const id = stockId(stock, order.offer);
    const orders = inbound.get(id) ?? [];
    orders.push(order);
    inbound.set(id, orders);
  }
  const usage = new Map<string, number>();
  for (const [version, quantity] of Object.entries(stock.usage ?? {})) {
    const id = stockId(stock, version);
    usage.set(id, (usage.get(id) ?? 0) + quantity);
  }
  return offers.filter((o) => !stock.versions?.[o.id])
    .flatMap((offer) => {
      const minimum = offer.minimum ?? 0;
      const used = usage.get(offer.id) ?? 0;
      const booked = confirmed.get(offer.id) ?? 0;
      const quantity = available.get(offer.id) ?? 0;
      const weekly = offer.unit === "u" ? Math.ceil(used / 400) * 100 : Math.ceil(used / 4);
      const extra = Math.max(weekly - booked, 0) + minimum;
      const required = (missing.get(offer.id) ?? 0) + take(offer.id, end, extra);
      const orders = inbound.get(offer.id) ?? [];
      const [order] = orders.sort((a, b) => a.expected.localeCompare(b.expected));
      const arriving = orders.reduce((total, entry) =>
        total + (entry.expected >= today && entry.expected <= end ? pending(entry) : 0), 0);
      const gap = firstGap.get(offer.id);
      const beforeDelivery = gap && order && order.expected > gap ? gap : undefined;
      const packs = Math.max(0, Math.ceil(required / (offer.size * 100)) - arriving);
      const low = quantity < minimum;
      if (!packs && !minimum && !order) return [];
      return [
        {
          offer,
          low,
          available: quantity / 100,
          minimum: minimum / 100,
          weekly: weekly / 100,
          booked: booked / 100,
          order,
          orderCount: orders.length,
          arriving,
          beforeDelivery,
          packs,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.low) - Number(a.low) ||
        Number(!!b.packs) - Number(!!a.packs) ||
        a.offer.name.localeCompare(b.offer.name),
    );
}
