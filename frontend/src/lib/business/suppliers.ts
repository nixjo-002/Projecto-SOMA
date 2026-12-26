// Copia de mobile/src/business/suppliers.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import type { Offer } from "./model";
import { offerHistory, type PriceLine } from "./offerHistory";
import type { supplyAlerts } from "./insights";

export function suppliers(offers: Offer[]) {
  const groups = new Map<string, { name: string; offer: string; lines: PriceLine[] }>();
  for (const group of offerHistory(offers))
    for (const line of group.lines) {
      const o = line.current;
      const key = o.supplier.toLowerCase();
      const row = groups.get(key) ?? { name: o.supplier, offer: o.id, lines: [] };
      row.lines.push(line);
      groups.set(key, row);
    }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export function orderDraft(alerts: ReturnType<typeof supplyAlerts>, supplier: string, date: string) {
  const lines = alerts.filter(
    (i) => i.date === date && i.supplier.toLowerCase() === supplier.toLowerCase() && i.packs > 0,
  );
  if (!lines.length) return "";
  return [
    "Hola, ¿me confirman disponibilidad y precio para el " + date.split("-").reverse().join("/") + "?",
    ...lines.map((i) => "• " + i.name + " · " + i.packs + " × " + i.size + " " + i.unit),
    "Gracias.",
  ].join("\n");
}
