import type { Workshop } from "../model";

// Límites solo para vistas ocultas. Una vista activa muestra todos los datos.
export function retainCash({ cash, orders }: Pick<Workshop, "cash" | "orders">) {
  if (!cash) return false;
  return orders.length + cash.entries.length + cash.bills.length + (cash.paidPurchases?.length ?? 0) <= 40;
}

export function retainedSnapshot<T>(active: boolean, data: T, previous: T | null) {
  return active || previous === data ? data : null;
}
