// Copia de mobile/src/business/orders.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
export type Customer = { id: string; name: string; phone: string };
export const labels = {
  confirmed: "Confirmado",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};
export type Status = keyof typeof labels;
export const next: Partial<Record<Status, Status>> = {
  confirmed: "preparing",
  preparing: "ready",
  ready: "delivered",
};
export type Order = {
  revision?: number;
  changes?: {through?:number; customerName?:string; at:string; name:string; quantity:number; sale:number; notes:string; customer:string}[] | null;
  pickupHistory?: string[];
  cart?: string | null;
  webRequest?: boolean;
  discount?: number;
  estimated?: number;
  production?: import("./inventory").Run | null;
  quote: string;
  customer: string;
  status: Status;
  delivery: string;
  paymentDue?: string | null;
  starts: string;
  finishes: string;
  buffer: number;
  notes: string;
  quantity: number;
  product: string;
  sale: number;
  entries: {
    correction?: boolean | null;
    commercial?: boolean;
    sequence: number;
    cents: number;
    method: "cash" | "transfer";
    created: string;
  }[];
};
export const paid = (o: Order) => o.entries.reduce((sum, e) => sum + e.cents, 0);
export const due = (o: Order) => (o.status === "cancelled" ? 0 : o.sale - paid(o));
export const openOrder = (o: Order) => o.status !== "cancelled" && o.status !== "delivered";
export const when = (local: string) =>
  local.slice(8, 10) + "/" + local.slice(5, 7) + "/" + local.slice(0, 4) + " · " + local.slice(11);
export function previewSlot(day: string, hour: string, minutes: number, buffer: string) {
  const time = hour.trim().replace(/^(\d{2})(\d{2})$/, "$1:$2");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !/^\d+$/.test(buffer) || Number(buffer) > 1440) return null;
  const delivery = day + "T" + time;
  const stamp = Date.parse(delivery + ":00Z");
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 16) !== delivery) return null;
  const before = (n: number) => new Date(stamp - n * 60000).toISOString().slice(0, 16);
  return { delivery, starts: before(minutes + Number(buffer)), finishes: before(Number(buffer)) };
}
export function overlaps(slot: { starts: string; finishes: string }, o: Order) {
  return (
    (o.status === "confirmed" || o.status === "preparing") &&
    o.starts < o.finishes &&
    slot.starts < slot.finishes &&
    o.starts < slot.finishes &&
    o.finishes > slot.starts
  );
}

// Busca el último hueco anterior sin cambiar la hora prometida al cliente.
export function earlierSlot(
  slot: NonNullable<ReturnType<typeof previewSlot>>,
  orders: Order[],
  skip?: string,
  now = Date.now(),
) {
  const stamp = (value: string) => Date.parse(value + ":00-05:00");
  const duration = stamp(slot.finishes) - stamp(slot.starts);
  if (!duration) return null;
  let finish = stamp(slot.finishes);
  const active = orders.filter(
    (o) =>
      o.quote !== skip && (o.status === "confirmed" || o.status === "preparing") && o.starts < o.finishes,
  );
  for (const o of active.sort((a, b) => b.starts.localeCompare(a.starts))) {
    if (stamp(o.starts) < finish && stamp(o.finishes) > finish - duration) finish = stamp(o.starts);
  }
  const buffer = (stamp(slot.delivery) - finish) / 60000;
  if (finish === stamp(slot.finishes) || buffer > 1440 || finish - duration < now) return null;
  return { buffer, start: new Date(finish - duration - 5 * 3600000).toISOString().slice(0, 16) };
}

// Una cotización vinculada sigue ocupada aunque se cancele el pedido.
export function unusedQuotes({ quotes, orders }: Pick<import("./model").Workshop, "quotes" | "orders">) {
  const used = new Set(orders.map((order) => order.quote));
  return quotes.filter((quote) => !quote.webRequest && !used.has(quote.id));
}

type Slot = NonNullable<ReturnType<typeof previewSlot>>;
const instant = (value: string) => Date.parse(value + ":00-05:00");
export const startsInPast = (slot: Slot, now = Date.now()) => instant(slot.starts) < now;

// Conserva el intervalo de traslado. El usuario decide si acepta el cambio de entrega.
export function laterDelivery(slot: Slot, orders: Order[], skip?: string, now = Date.now()) {
  const duration = instant(slot.finishes) - instant(slot.starts);
  const buffer = instant(slot.delivery) - instant(slot.finishes);
  let start = Math.max(instant(slot.starts), Math.ceil((now + 60000) / 300000) * 300000);
  if (duration > 0) {
    const active = orders
      .filter(
        (o) =>
          o.quote !== skip && (o.status === "confirmed" || o.status === "preparing") && o.starts < o.finishes,
      )
      .sort((a, b) => a.starts.localeCompare(b.starts));
    for (const o of active) {
      if (instant(o.starts) >= start + duration) break;
      start = Math.max(start, instant(o.finishes));
    }
  }
  return new Date(start + duration + buffer - 5 * 3600000).toISOString().slice(0, 16);
}

export const collectionDay = (o: Order, today: string) =>
  o.paymentDue || (o.status === "delivered" ? today : o.delivery.slice(0, 10));

export const paymentLabel = (day: string, today: string) =>
  day === today
    ? "Vence hoy"
    : (day < today ? "Vencido desde el " : "Pago acordado para el ") + day.split("-").reverse().join("/");
