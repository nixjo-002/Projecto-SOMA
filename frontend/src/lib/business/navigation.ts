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

type SetupData = Pick<Workshop, "offers" | "recipes" | "products" | "quotes" | "orders">;
export function firstSale(data: SetupData) {
  if (data.orders.length) return null;
  const products = latest(data.products);
  const recipes = latest(data.recipes);
  const ready = products.filter((p) => p.recipe);
  const quotes = data.quotes.filter((q) => !q.webRequest);
  const steps: {
    title: string;
    help: string;
    example: string;
    label: string;
    done: boolean;
    action:
      | { kind: "offer" | "recipe" }
      | { kind: "product"; recipe?: string }
      | { kind: "link" | "quote"; product: Workshop["products"][number] }
      | { kind: "create"; quote: Workshop["quotes"][number] }
      | { kind: "page"; key: string };
  }[] = [
    {
      title: "¿Qué compras para producir?",
      help: "Un insumo es algo que usas para preparar lo que vendes. Ten a mano el precio y el tamaño del paquete.",
      example: "Una bolsa de harina de 1 kg cuesta $2. Registra 1000 g y $2 por la bolsa completa.",
      label: "Registrar mi primer insumo",
      done: !!data.offers.length,
      action: { kind: "offer" },
    },
    {
      title: "¿Cuánto usas cada vez?",
      help: "Una tanda es lo que preparas de una sola vez. Anota cuánto usas de cada ingrediente y cuántas piezas salen.",
      example: "Si preparas 12 brownies con 250 g de harina, esa tanda usa $0,50 de la bolsa de $2.",
      label: "Crear mi primera receta",
      done: !!recipes.length,
      action: { kind: "recipe" },
    },
    {
      title: "¿Cómo lo vendes?",
      help: "El producto es lo que recibe el cliente. Elige la receta, cuántas piezas incluye y cuánto cuesta el empaque.",
      example: "De una tanda de 12 brownies salen 3 cajas de 4. Cada caja es un producto con 4 porciones.",
      label: products.length ? "Vincular una receta" : "Crear mi primer producto",
      done: !!ready.length,
      action:
        products.length > 1
          ? { kind: "page", key: "product" }
          : products.length
            ? { kind: "link", product: products[0] }
            : { kind: "product", recipe: recipes.length === 1 ? recipes[0].id : undefined },
    },
    {
      title: "¿Cuánto cobrarías?",
      help: "Una cotización muestra cuánto cuesta preparar una venta y cuánto te queda. Puedes guardarla sin comprometerte con un cliente.",
      example: "Para vender 3 cajas de 4 brownies, escribe 3 en cantidad y el precio de una sola caja.",
      label: ready.length === 1 ? "Calcular mi precio" : "Elegir un producto para cotizar",
      done: !!quotes.length,
      action: ready.length === 1 ? { kind: "quote", product: ready[0] } : { kind: "page", key: "product" },
    },
    {
      title: "¿Ya te confirmaron la compra?",
      help: "Cuando el cliente acepte el precio, elige su nombre y la entrega. Puedes revisar todo antes de confirmar.",
      example:
        "Al confirmar reservas tiempo para preparar las cajas. Registra el anticipo solo cuando recibas el dinero.",
      label: quotes.length === 1 ? "Preparar mi primer pedido" : "Elegir una cotización",
      done: false,
      action: quotes.length === 1 ? { kind: "create", quote: quotes[0] } : { kind: "page", key: "quote" },
    },
  ];
  const index = steps.findIndex((s) => !s.done);
  return { ...steps[index], step: index + 1, total: steps.length };
}

export function overview(data: SetupData) {
  const open = saleRows(data.orders.filter(openOrder));
  let next: Order | undefined;
  for (const order of open) {
    if (!next || order.delivery < next.delivery) next = order;
  }
  return {
    count: open.length,
    next,
    ...balances(data.orders),
    setup: firstSale(data),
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
