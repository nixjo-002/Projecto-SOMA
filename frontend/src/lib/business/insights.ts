// Copia de mobile/src/business/insights.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { netPurchases } from "./inventory";
import type { Workshop } from "./model";

export type Report = {
  sales: number;
  measured: number;
  cost: number;
  profit: number;
  count: number;
  saleCount?: number;
  missing: number;
  undated: number;
  collected: number;
  refunds: number;
  commercial?: number;
  purchases: number;
  losses: number;
  cancelledCost: number;
  products: { family: string; name: string; quantity: number; sale: number; profit: number; cost: number }[];
  waste: { recipe: string; name: string; discarded: number; keep: number }[];
  prices: {
    name: string;
    supplier: string;
    unit: string;
    current: number;
    previous: number | null;
    day: string;
    prior: string | null;
  }[];
};

export function shiftMonth(month: string, change: number) {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + change, 1)).toISOString().slice(0, 7);
}
export function percent(n: number, total: number) {
  return total > 0 ? ((100 * n) / total).toFixed(1).replace(".", ",") + " %" : "—";
}
export function supplyAlerts(data: Pick<Workshop, "stock" | "purchases">) {
  const days = netPurchases(data);
  return Object.entries(days).flatMap(([date, day]) =>
    day.items.filter((i) => i.packs > 0).map((i) => ({ ...i, date })),
  );
}
