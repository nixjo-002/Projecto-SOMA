// Copia de mobile/src/business/replenishment.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { stockQueue, type Lot } from "./inventory";
import type { Workshop } from "./model";
import { pending } from "./supplyOrders";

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
    if (l.offer && !expired(l, today)) available.set(l.offer, (available.get(l.offer) ?? 0) + l.remaining);
  const confirmed = new Map<string, number>();
  const firstGap = new Map<string, string>();
  const missing = new Map<string, number>();
  for (const day of Object.keys(purchases).sort()) {
    if (day > end) break;
    for (const item of purchases[day].items) {
      const amount = Math.round(item.gross * 100);
      confirmed.set(item.id, (confirmed.get(item.id) ?? 0) + amount);
      const date = day < today ? today : day;
      const deficit = take(item.id, date, amount);
      if (deficit && !firstGap.has(item.id)) firstGap.set(item.id, date);
      missing.set(item.id, (missing.get(item.id) ?? 0) + deficit);
    }
  }
  const inbound = new Map(stock.supplies?.filter(pending).map((o) => [o.offer, o]));
  return offers
    .flatMap((offer) => {
      const minimum = offer.minimum ?? 0;
      const used = stock.usage?.[offer.id] ?? 0;
      const booked = confirmed.get(offer.id) ?? 0;
      const quantity = available.get(offer.id) ?? 0;
      const weekly = offer.unit === "u" ? Math.ceil(used / 400) * 100 : Math.ceil(used / 4);
      const extra = Math.max(weekly - booked, 0) + minimum;
      const required = (missing.get(offer.id) ?? 0) + take(offer.id, end, extra);
      const order = inbound.get(offer.id);
      const arriving = order && order.expected >= today && order.expected <= end ? pending(order) : 0;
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
