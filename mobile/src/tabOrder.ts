export const bars = ["main", "admin", "manage", "member", "finance", "business", "consult"] as const;
export type Bar = typeof bars[number];
export type Orders = Partial<Record<Bar, string[]>>;

export function parseOrders(raw: string | null): Orders {
  const result: Orders = {};
  if (!raw) return result;
  try {
    const parsed = JSON.parse(raw);
    for (const bar of bars) {
      const ids = parsed?.[bar];
      if (Array.isArray(ids) && ids.length <= 30 && ids.every(id => typeof id === "string"))
        result[bar] = [...new Set<string>(ids)];
    }
  } catch {
    // Una preferencia dañada nunca debe impedir el ingreso.
  }
  return result;
}

export function ordered<T extends string>(visible: readonly T[], saved: readonly string[] = []): T[] {
  const allowed = new Set<string>(visible);
  return [...new Set([...saved.filter(id => allowed.has(id)), ...visible])] as T[];
}

// Al mover las visibles, mantener el hueco de las funciones temporalmente desactivadas.
export function rememberOrder(previous: readonly string[], next: string[]) {
  let index = 0;
  const merged = previous.map(id => next.includes(id) ? next[index++] : id);
  return [...merged, ...next.slice(index)];
}

export function moved<T>(items: readonly T[], from: number, to: number) {
  const copy = [...items];
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}

export function dragSlot(from: number, dx: number, width: number, count: number) {
  if (width <= 0) return from;
  return Math.max(0, Math.min(count - 1, from + Math.sign(dx) * Math.round(Math.abs(dx) * count / width)));
}

export const memberTabs = ["index", "pagos", "prestamo", "grupo"] as const;
export function memberEntry(slug: string, saved?: string[]) {
  const first = ordered(memberTabs, saved)[0];
  return first === "index" ? `/socio/${slug}` as const : `/socio/${slug}/${first}` as const;
}

// Conservar las entradas históricas hasta que el usuario mueva su primera pestaña.
export function barOrder(bar: Bar, orders: Orders): string[] {
  return orders[bar] ?? (bar === "manage" ? ["pagos"] : bar === "admin" ? ["groups"] : []);
}
