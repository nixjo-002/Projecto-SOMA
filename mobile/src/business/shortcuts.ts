export const shortcuts = [
  ["order", "Pedidos", "bag-handle-outline"],
  ["quote", "Cotizaciones", "calculator-outline"],
  ["recipe", "Recetas", "restaurant-outline"],
  ["product", "Productos", "cube-outline"],
] as const;

export function initialSection(section?: string | string[]) {
  return shortcuts.find(([key]) => key === section)?.[0] ?? "results";
}
