// Copia de mobile/src/business/shoppingDays.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { netPurchases, stockId } from "./inventory";
import type { Workshop } from "./model";
import { pending } from "./supplyOrders";

// Proyección para decidir qué comprar. Nunca convierte una orden en existencias.
export function shoppingDays(data: Pick<Workshop, "stock" | "offers" | "purchases">, today: string) {
  const days = data.stock.inventoryMode === "off" ? {} as ReturnType<typeof netPurchases> : netPurchases({ stock: { ...data.stock, today }, purchases: data.purchases });
  const prices = new Map(data.offers.map((o) => [o.id, o.cents]));
  type Arrival = { number: number; expected: string; left: number };
  const inbound = new Map<string, Arrival[]>();
  for (const order of data.stock.supplies ?? []) {
    const left = pending(order);
    if (left <= 0) continue;
    const key = stockId(data.stock, order.offer);
    const rows = inbound.get(key) ?? [];
    rows.push({ number: order.number, expected: order.expected, left });
    inbound.set(key, rows);
  }
  for (const rows of inbound.values()) rows.sort((a, b) => a.expected.localeCompare(b.expected));
  return Object.fromEntries(
    Object.entries(days).map(([date, day]) => {
      const needed = date < today ? today : date;
      const items = day.items.map((item) => {
        const arrivals = inbound.get(item.id) ?? [];
        let packs = item.packs;
        let check: Arrival | undefined;
        let receive: Arrival | undefined;
        for (const order of arrivals) {
          if (!packs) break;
          if (!order.left) continue;
          if (order.expected < today || order.expected > needed) {
            check ??= order;
            continue;
          }
          receive ??= order;
          const take = Math.min(packs, order.left);
          packs -= take;
          order.left -= take;
        }
        const ordered = item.packs - packs;
        const shortage = Math.max(0, Math.round(item.shortage * 100) - ordered * item.size * 100) / 100;
        const price = prices.get(item.id) ?? (item.packs ? item.cost / item.packs : 0);
        return {
          ...item,
          packs,
          cost: packs * price,
          shortage,
          ordered,
          verify: packs ? check?.expected : undefined,
          order: packs && check ? check.number : receive?.number,
        };
      });
      const buy = items.filter((i) => i.packs);
      const waiting = items.filter((i) => i.ordered);
      return [
        date,
        { ...day, date, items, buy, waiting, total: buy.reduce((sum, i) => sum + i.cost, 0) },
      ] as const;
    }),
  );
}

export type ShoppingDay = ReturnType<typeof shoppingDays>[string];

export function shoppingAction(day: ShoppingDay, today: string) {
  const { buy, waiting, date } = day;
  const when = date < today ? "Pendiente" : date === today ? "Hoy" : "Mañana";
  const first = buy.find((i) => i.verify) ?? buy[0] ?? waiting[0];
  if (!first) return;
  const receiveOnly = !buy.length;
  const title = receiveOnly
    ? "Por recibir · " +
      waiting
        .map((i) => i.name)
        .slice(0, 2)
        .join(", ") +
      (waiting.length > 2 ? "…" : "")
    : first.verify
      ? "Revisar entrega de " + first.name
      : "Faltan " + first.shortage + " " + first.unit + " de " + first.name;
  const hint = receiveOnly
    ? "Confirma la recepción antes de preparar."
    : first.verify
      ? first.verify < today
        ? "Pasó la fecha prevista. Confirma si llegó."
        : "La orden llega después de la preparación."
      : buy.length === 1
        ? "Ver lista de compras"
        : "Ver los " + buy.length + " insumos que faltan";
  return {
    icon: "basket-outline" as const,
    title,
    hint: when + " · " + hint,
    page: receiveOnly ? "suppliers/orders" : "purchases/" + date,
  };
}
