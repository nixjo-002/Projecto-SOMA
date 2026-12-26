// Copia de mobile/src/business/shortcuts.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
export const shortcuts = [
  ["order", "Pedidos", "bag-handle-outline"],
  ["quote", "Cotizaciones", "calculator-outline"],
  ["recipe", "Recetas", "restaurant-outline"],
  ["product", "Productos", "cube-outline"],
] as const;

export function initialSection(section?: string | string[]) {
  return shortcuts.find(([key]) => key === section)?.[0] ?? "results";
}
