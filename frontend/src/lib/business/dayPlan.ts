// Copia de mobile/src/business/dayPlan.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { todayEcuador } from "./format";
import { due, openOrder, type Order } from "./orders";
import { workStatus } from "./workshopSchedule";

export type Moment = {
  kind: "work" | "delivery";
  at: string;
  order: Order;
  label: string;
  urgent: boolean;
  lines: number;
  balance: number;
  unfinished: number;
};

// Se trabaja por producto, pero se entrega y cobra una sola vez por venta.
export function dayPlan(orders: Order[], now: number) {
  const today = todayEcuador(new Date(now));
  const tomorrow = new Date(Date.parse(today + "T00:00Z") + 86400000).toISOString().slice(0, 10);
  const carts = new Map<string, Moment>();
  const todayRows: Moment[] = [];
  const tomorrowRows: Moment[] = [];
  let future: Moment | undefined;
  function add(moment: Moment) {
    const day = moment.at.slice(0, 10);
    if (day <= today) todayRows.push(moment);
    else if (day === tomorrow) tomorrowRows.push(moment);
    else if (!future || moment.at < future.at) future = moment;
  }
  for (const order of orders) {
    if (!openOrder(order)) continue;
    const late = now >= Date.parse(order.delivery + ":00-05:00") + 60000;
    // Una entrega vencida reúne el trabajo pendiente en la misma acción.
    if (!late && order.status !== "ready") {
      const state = workStatus(order, now);
      add({
        kind: "work",
        at: order.status === "preparing" ? order.finishes : order.starts,
        order,
        label: state.upcoming
          ? "Preparar"
          : order.status === "preparing" && !state.urgent
            ? "Finalizar preparación"
            : state.label,
        urgent: state.urgent,
        lines: 1,
        balance: 0,
        unfinished: 0,
      });
    }
    const existing = order.cart && carts.get(order.cart);
    if (existing) {
      existing.lines++;
      if (order.status !== "ready") existing.unfinished++;
      existing.balance += due(order);
      continue;
    }
    const entry: Moment = {
      kind: "delivery",
      at: order.delivery,
      order,
      label: late ? "Entrega atrasada" : "Entregar",
      urgent: late,
      lines: 1,
      balance: due(order),
      unfinished: order.status === "ready" ? 0 : 1,
    };
    if (order.cart) carts.set(order.cart, entry);
    add(entry);
  }
  const byTime = (a: Moment, b: Moment) =>
    a.at.localeCompare(b.at) || Number(a.kind === "delivery") - Number(b.kind === "delivery");
  todayRows.sort(byTime);
  tomorrowRows.sort(byTime);
  return { today, tomorrow, todayRows, tomorrowRows, first: todayRows[0] ?? tomorrowRows[0] ?? future };
}

export function planTask({ kind, order }: Moment) {
  return kind === "delivery" && order.cart
    ? { kind: "sale" as const, cart: order.cart }
    : { kind: "detail" as const, order };
}

// Si ya venció la entrega, el trabajo pendiente aparece dentro de la entrega.
export function dayWork(rows: Moment[]) {
  return rows.reduce((count, row) => count + (row.kind === "work" ? 1 : row.urgent ? row.unfinished : 0), 0);
}
