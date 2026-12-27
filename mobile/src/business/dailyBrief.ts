import { stockId, type Lot } from "./inventory";
import { plural } from "../member/format";
import type { dayPlan } from "./dayPlan";
import { supplyAlerts } from "./insights";
import { money, type Recipe, type Workshop } from "./model";
import { collectionDay, due, type Order } from "./orders";
import { grossAmount } from "./recipeDraft";
import { pending } from "./supplyOrders";

export function expiryWindow(lots: Lot[], end: string) {
  return lots
    .filter((l) => l.remaining > 0 && l.expiry && l.expiry <= end)
    .sort((a, b) => a.expiry!.localeCompare(b.expiry!));
}

// Solo una receta directa. No se promete inventario para dos pedidos a la vez.
export function batchCapacity(recipe: Recipe, lots: Lot[], date: string, versions?: Record<string, string>) {
  if (recipe.components?.length || !recipe.ingredients.length) return null;
  const available = new Map<string, number>();
  for (const l of lots) {
    if (!l.offer || (l.expiry && l.expiry < date)) continue;
    const key = versions?.[l.offer] ?? l.offer;
    available.set(key, (available.get(key) ?? 0) + l.remaining);
  }
  const seen = new Set<string>();
  let capacity = Infinity;
  for (const line of recipe.ingredients) {
    const id = versions?.[line.id] ?? line.id;
    if (seen.has(id) || line.quantity <= 0) return null;
    seen.add(id);
    const stock = available.get(id) ?? 0;
    const upper = Math.floor(stock / (100 * line.quantity));
    let low = 0,
      high = upper;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (Math.round(grossAmount(line.quantity, line.unit, line.waste, mid) * 100) <= stock) low = mid;
      else high = mid - 1;
    }
    capacity = Math.min(capacity, low);
  }
  return capacity;
}

export function dueThroughToday(order: Order, today: string) {
  return due(order) > 0 && collectionDay(order, today) <= today;
}

export function dailyBrief(data: Workshop, plan: ReturnType<typeof dayPlan>) {
  const { today, tomorrow } = plan;
  const deliveries = plan.todayRows.filter((r) => r.kind === "delivery");
  const scheduled = deliveries.filter((r) => r.at.startsWith(today)).length;
  const past = deliveries.length - scheduled;
  let collect = 0;
  for (const order of data.orders) {
    if (dueThroughToday(order, today)) collect += due(order);
  }
  const lots = expiryWindow(data.stock.lots, tomorrow);
  const lot = lots[0];
  const alerts: {
    icon: "time-outline" | "basket-outline" | "layers-outline";
    title: string;
    hint: string;
    page: string;
  }[] = [];
  if (lot) {
    const item =
      (lot.offer
        ? data.offers.find((o) => o.id === lot.offer)
        : data.recipes.find((r) => r.id === lot.recipe)
      )?.name ?? "Lote";
    const label = lot.expiry! < today ? "Vencido" : lot.expiry === today ? "Vence hoy" : "Vence mañana";
    alerts.push({
      icon: "time-outline",
      title: label + " · " + item,
      hint:
        lots.length === 1
          ? "Revisar el lote en inventario"
          : plural(lots.length, "lote", "lotes") + " para revisar en inventario",
      page: "stock/expiry",
    });
  }
  const gap = Object.keys(data.purchases).some((day) => day <= tomorrow)
    ? supplyAlerts({ purchases: data.purchases, stock: { ...data.stock, today } }).find(
        (a) => a.date <= tomorrow,
      )
    : undefined;
  if (gap) {
    const inbound = data.stock.supplies?.find((o) => stockId(data.stock, o.offer) === gap.id && pending(o));
    alerts.push({
      icon: "basket-outline",
      title: "Faltan " + gap.shortage + " " + gap.unit + " de " + gap.name,
      hint: inbound
        ? "Revisa la orden #" + inbound.number + " antes de comprar."
        : (gap.date <= today ? "Para hoy" : "Para mañana") + " · Revisar lista de compras",
      page: inbound ? "suppliers/orders" : "purchases/" + gap.date,
    });
  }
  const next = [...plan.todayRows, ...plan.tomorrowRows].find(
    (r) => r.kind === "work" && r.order.status === "confirmed",
  );
  if (next && !gap) {
    const quote =
      data.quotes.find((q) => q.id === next.order.quote)?.snapshot ?? data.olderPlans?.[next.order.quote];
    if (quote?.recipe && !quote.preparations?.length) {
      const date = next.at.slice(0, 10);
      const capacity = batchCapacity(quote.recipe, data.stock.lots, date < today ? today : date, data.stock.versions);
      if (capacity !== null && capacity > 0)
        alerts.push({
          icon: "layers-outline",
          title: plural(capacity, "tanda posible", "tandas posibles"),
          hint: quote.recipe.name + " · Antes de descontar otros pedidos.",
          page: "order/work",
        });
    }
  }
  return { scheduled, past, collect, alerts, collectionLabel: money(collect) };
}
