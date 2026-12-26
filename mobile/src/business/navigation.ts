import { latest, type Workshop } from "./model";
import { due, openOrder } from "./orders";
import { saleRows } from "./sales";

export const groups = [
  {
    name: "Ventas",
    items: [
      ["order", "Pedidos", "bag-handle-outline"],
      ["customer", "Clientes", "people-outline"],
      ["quote", "Cotizaciones", "calculator-outline"],
      ["catalog", "Catálogo y solicitudes", "storefront-outline"],
    ],
  },
  {
    name: "Producción",
    items: [
      ["offer", "Insumos", "pricetags-outline"],
      ["recipe", "Recetas", "restaurant-outline"],
      ["product", "Productos", "cube-outline"],
      ["stock", "Inventario", "layers-outline"],
    ],
  },
  {
    name: "Finanzas",
    items: [
      ["cash", "Caja", "wallet-outline"],
      ["insights", "Resultados", "stats-chart-outline"],
    ],
  },
] as const;
export function sections(data: Pick<Workshop, "cash" | "localCatalog">) {
  return groups.map((g) => ({
    name: g.name,
    items: [...g.items].filter(([key]) =>
      key === "catalog" ? data.localCatalog : key === "cash" ? !!data.cash : true,
    ),
  }));
}
export function overview(data: Pick<Workshop, "offers" | "recipes" | "products" | "quotes" | "orders">) {
  const products = latest(data.products);
  const steps = [
    { key: "offer", title: "Registra tu primer insumo", done: !!data.offers.length },
    { key: "recipe", title: "Crea una receta", done: !!data.recipes.length },
    {
      key: "product",
      title: products.length ? "Vincula un producto a su receta" : "Crea un producto",
      done: products.some((p) => p.recipe),
    },
    { key: "product", title: "Elige un producto para cotizar", done: !!data.quotes.length },
    { key: "quote", title: "Crea tu primer pedido", done: !!data.orders.length },
  ];
  const index = steps.findIndex((s) => !s.done);
  const open = saleRows(data.orders.filter(openOrder));
  return {
    count: open.length,
    next: open[0],
    due: data.orders.reduce((n, o) => n + due(o), 0),
    setup: data.orders.length || index < 0 ? null : { ...steps[index], step: index + 1, total: steps.length },
  };
}
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export function searchRows<T>(rows: T[], term: string, label: (row: T) => string) {
  const words = normalize(term).split(/\s+/);
  if (!words[0]) return rows;
  return rows.filter((row) => {
    const value = normalize(label(row));
    return words.every((w) => value.includes(w));
  });
}
