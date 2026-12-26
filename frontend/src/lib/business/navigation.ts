// Copia de mobile/src/business/navigation.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { latest, type Workshop } from "./model";
import { due, openOrder, type Order } from "./orders";
import { saleRows } from "./sales";

export const groups = [
  {
    name: "Ventas",
    items: [
      ["order", "Pedidos", "bag-handle-outline"],
      ["customer", "Clientes", "people-outline"],
      ["quote", "Cotizaciones", "calculator-outline"],
      ["catalog", "Presencia digital", "storefront-outline"],
    ],
  },
  {
    name: "Producción",
    items: [
      ["offer", "Insumos", "pricetags-outline"],
      ["recipe", "Recetas", "restaurant-outline"],
      ["product", "Productos", "cube-outline"],
      ["purchases", "Compras", "cart-outline"],
      ["suppliers", "Proveedores", "people-circle-outline"],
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
export function balances(orders: Order[]) {
  let pending = 0;
  let delivered = 0;
  for (const order of orders) {
    const amount = due(order);
    pending += amount;
    if (order.status === "delivered") delivered += amount;
  }
  return { due: pending, delivered };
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
  let next: Order | undefined;
  for (const order of open) {
    if (!next || order.delivery < next.delivery) next = order;
  }
  return {
    count: open.length,
    next,
    ...balances(data.orders),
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
