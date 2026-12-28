const defaults = ['miembros', 'pagos', 'capital', 'reportes', 'configuracion'];

export function groupNavigationOrder(saved?: string | null): string[] {
  let parsed: unknown;
  try {
    parsed = saved ? JSON.parse(saved) : [];
  } catch {
    parsed = [];
  }
  const order = new Set<string>();
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const id = item === 'resumen' ? 'reportes' : item;
      if (defaults.includes(id)) order.add(id);
    }
  }
  defaults.forEach(id => order.add(id));
  return Array.from(order);
}
