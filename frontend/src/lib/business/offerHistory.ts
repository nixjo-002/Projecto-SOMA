// Copia de mobile/src/business/offerHistory.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import type { Offer } from "./model";

export type PriceLine = { current: Offer; previous: Offer[] };
export const supplyKey = (name: string, unit: string) => JSON.stringify([name.toLowerCase(), unit]);
export function offerHistory(offers: Offer[]) {
  const groups = new Map<string, Map<string, PriceLine>>();
  for (const o of [...offers].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const key = supplyKey(o.name, o.unit);
    const pack = JSON.stringify([o.supplier.toLowerCase(), o.size]);
    const lines = groups.get(key) ?? new Map<string, PriceLine>();
    groups.set(key, lines);
    const line = lines.get(pack);
    if (line) line.previous.push(o);
    else lines.set(pack, { current: o, previous: [] });
  }
  return Array.from(groups, ([key, entries]) => {
    const lines = [...entries.values()];
    const newest = lines[0].current;
    lines.sort((a, b) => comparePrice(a.current, b.current));
    return { key, newest, lines };
  });
}
export function comparePrice(a: Offer, b: Offer) {
  return a.cents * b.size - b.cents * a.size;
}
export function changeLabel(cents: number, prior: number) {
  if (cents === prior) return "Sin cambios";
  const delta = (Math.abs(cents - prior) * 100) / prior;
  return (
    (cents > prior ? "Subió " : "Bajó ") +
    (delta < 0.1 ? "menos del 0,1" : Number(delta.toFixed(1)).toLocaleString("es-EC")) +
    " %"
  );
}

export function currentIds(offers: Offer[]) {
  return new Set(offerHistory(offers).flatMap((group) => group.lines.map((line) => line.current.id)));
}
