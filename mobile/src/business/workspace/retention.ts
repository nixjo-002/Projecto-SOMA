import type { Workshop } from "../model";

// Límites solo para vistas ocultas. Una vista activa muestra todos los datos.
export function retainCash({ cash, orders }: Pick<Workshop, "cash" | "orders">) {
  if (!cash) return false;
  return orders.length + cash.entries.length + cash.bills.length + (cash.paidPurchases?.length ?? 0) <= 40;
}

export function retainedSnapshot<T>(active: boolean, data: T, previous: T | null) {
  return active || previous === data ? data : null;
}

// Los accesos directos tienen filtros o formularios propios. Al salir de uno,
// su clave cambia y la próxima visita normal empieza en la pestaña principal.
export function workspacePage(section: string | undefined, page: string, tab: "order" | "stock") {
  return section === tab ? page : tab;
}

export function retainOrders({ orders }: Pick<Workshop, "orders">) {
  return orders.length <= 24;
}

export function retainInventory({ lots, events, inventoryMode }: Workshop["stock"]) {
  return inventoryMode !== "off" && lots.length + events.length <= 32;
}
