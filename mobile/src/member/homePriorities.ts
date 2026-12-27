import { daysBetween, longDay, plural } from "./format";
import type { ServiceCatalog } from "./serviceNavigation";

export function deliveryHint(
  deliveries: NonNullable<ServiceCatalog["home"]>["deliveries"] | undefined,
  today: string,
) {
  if (!deliveries) return "Consulta tus ventas y pedidos";
  if (!deliveries.open) return "Sin entregas pendientes";
  const count = plural(deliveries.open, "pedido en curso", "pedidos en curso");
  if (!deliveries.next) return count;
  const [day, time] = deliveries.next.split("T");
  const diff = daysBetween(today, day);
  const when =
    diff < 0
      ? "Pendiente del " + longDay(day, today)
      : diff === 0
        ? "Hoy"
        : diff === 1
          ? "Mañana"
          : longDay(day, today);
  return count + "\n" + (diff < 0 ? when : "Entrega " + when.toLowerCase()) + " a las " + time;
}
export function financeHint(count?: number | null) {
  if (count == null) return "Consulta tus movimientos";
  return count
    ? plural(count, "pendiente en tu agenda", "pendientes en tu agenda")
    : "Sin recordatorios para hoy";
}
export function homePriority(home: ServiceCatalog["home"], today: string) {
  const delivery = home?.deliveries?.next;
  return home?.reminders && (!delivery || delivery.slice(0, 10) > today) ? "personal" : "business";
}
