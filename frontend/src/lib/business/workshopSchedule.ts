// Copia de mobile/src/business/workshopSchedule.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import type { Order } from "./orders";
import { todayEcuador } from "./format";

const stamp = (time: string) => Date.parse(time + ":00-05:00");

export function productionDays(orders: Order[]) {
  const days = new Map<string, Order[]>();
  for (const order of orders) {
    if (order.status !== "confirmed" && order.status !== "preparing") continue;
    const day = order.starts.slice(0, 10);
    const list = days.get(day) ?? [];
    list.push(order);
    days.set(day, list);
  }
  return Array.from(days, ([day, lines]) => ({
    day,
    lines: lines.sort((a, b) => a.starts.localeCompare(b.starts) || a.delivery.localeCompare(b.delivery)),
    minutes: lines.reduce((sum, o) => sum + (stamp(o.finishes) - stamp(o.starts)) / 60000, 0),
  })).sort((a, b) => a.day.localeCompare(b.day));
}

// El aviso orienta al usuario, pero nunca cambia el estado de producción del pedido.
export function workStatus(order: Order, now: number) {
  if (now >= stamp(order.delivery) + 60000) return { label: "Entrega atrasada", urgent: true };
  if (order.status === "preparing") {
    return now >= stamp(order.finishes) + 60000
      ? { label: "Revisar preparación", urgent: true }
      : { label: "En preparación", urgent: false };
  }
  const elapsed = now - stamp(order.starts);
  if (elapsed >= 60000) return { label: "Inicio pendiente", urgent: true };
  if (elapsed >= 0) return { label: "Empezar ahora", urgent: false };
  return { label: "Programado", urgent: false, upcoming: true };
}

export function nextWorkChange(orders: Order[], now: number) {
  let next = stamp(todayEcuador(new Date(now)) + "T00:00") + 86400000;
  for (const order of orders) {
    const start = stamp(order.starts);
    const times =
      order.status === "ready"
        ? []
        : order.status === "preparing"
          ? [stamp(order.finishes) + 60000]
          : [start, start + 60000];
    for (const time of [...times, stamp(order.delivery) + 60000]) {
      if (time > now && time < next) next = time;
    }
  }
  return next;
}

// Conserva el total y los minutos de todo el día aunque solo se vea una parte.
export function visibleDays(days: ReturnType<typeof productionDays>, limit: number) {
  const page = [];
  let remaining = limit;
  for (const day of days) {
    if (remaining <= 0) break;
    const visible = day.lines.slice(0, remaining);
    page.push({ ...day, visible });
    remaining -= visible.length;
  }
  return page;
}
