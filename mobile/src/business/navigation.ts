import { latest, type Workshop } from "./model";
import { unusedQuotes, due, openOrder, type Order } from "./orders";
import { saleRows } from "./sales";

export const groups = [
  {
    name: "Comercial",
    items: [
      ["order", "Ventas y pedidos", "bag-handle-outline"],
      ["customer", "Clientes", "people-outline"],
      ["quote", "Cotizaciones", "calculator-outline"],
      ["catalog", "Presencia digital", "storefront-outline"],
    ],
  },
  {
    name: "Producción y compras",
    items: [
      ["product", "Productos", "cube-outline"],
      ["recipe", "Recetas", "book-outline"],
      ["purchases", "Compras", "cart-outline"],
      ["suppliers", "Proveedores", "people-circle-outline"],
      ["stock", "Inventario", "layers-outline"],
      ["offer", "Insumos y precios", "pricetags-outline"],
    ],
  },
  {
    name: "Finanzas",
    items: [
      ["cash", "Caja", "wallet-outline"],
    ],
  },
] as const;
type Options = { stock?: Pick<Workshop["stock"], "inventoryMode" | "manualProducts"> };
export function sections(data: Pick<Workshop, "cash" | "localCatalog"> & Options) {
  return groups.map((g) => ({
    name: g.name,
    items: [...g.items].filter(([key]) =>
      key === "stock" ? data.stock?.inventoryMode !== "off" : key === "catalog" ? data.localCatalog : key === "cash" ? !!data.cash : true,
    ),
  })).filter(({ items }) => items.length > 0);
}
type NavigationData = Options & Pick<Workshop, "activity" | "recipes" | "cash" | "localCatalog">;

export function businessTabs(data: NavigationData) {
  return [
    ["results", "Panel", "home-outline", "home"],
    ["order", "Ventas", "bag-handle-outline", "bag-handle"],
    data.activity === "preparations" || data.recipes.length
      ? data.cash
        ? (["cash", "Caja", "wallet-outline", "wallet"] as const)
        : (["recipe", "Recetas", "book-outline", "book"] as const)
      : (["product", "Productos", "pricetag-outline", "pricetag"] as const),
    data.stock?.inventoryMode === "off"
      ? data.cash
        ? (["recipe", "Recetas", "book-outline", "book"] as const)
        : (["product", "Productos", "pricetag-outline", "pricetag"] as const)
      : (["stock", "Inventario", "cube-outline", "cube"] as const),
    ["more", "Más", "grid-outline", "grid"],
  ] as const;
}

export function moreSections(data: NavigationData) {
  const tabs = new Set<string>(businessTabs(data).map(([key]) => key));
  return sections(data)
    .map(({ name, items }) => ({ name, items: items.filter(([key]) => !tabs.has(key)) }))
    .filter(({ items }) => items.length > 0);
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

type SetupData = Options & Pick<Workshop, "activity" | "offers" | "recipes" | "products" | "quotes" | "orders">;
export function firstSale(data: SetupData) {
  if (data.orders.some((o) => o.status !== "cancelled")) return null;
  const products = latest(data.products);
  const recipes = latest(data.recipes);
  const ready = products.filter((p) => p.recipe);
  const quotes = unusedQuotes(data);
  if ((data.activity !== "preparations" || data.stock?.manualProducts) && products.length && !recipes.length && !ready.length && !quotes.length) {
    return {
      mode: "direct" as const,
      title: products.length === 1 ? products[0].name : "Tus productos están listos",
      help: products.some((p) => p.stockOffer)
        ? "SOMA calcula el costo de los artículos vinculados a tus compras. Confirma la venta cuando hayas cobrado y entregado."
        : "Indica cuánto te costó cada unidad y revisa cuánto te queda. Confirma cuando hayas cobrado y entregado.",
      step: 2,
      total: 2,
      label: "Registrar mi primera venta",
      action: { kind: "sell" as const, product: products.length === 1 ? products[0].id : undefined },
    };
  }
  const unlinked = products.filter((p) => !p.stockOffer);
  const steps: {
    title: string;
    help: string;
    example: string;
    label: string;
    done: boolean;
    action:
      | { kind: "offer" | "recipe" }
      | { kind: "quote" }
      | { kind: "product"; recipe?: string }
      | { kind: "link" | "quote"; product: Workshop["products"][number] }
      | { kind: "create"; quote: Workshop["quotes"][number] }
      | { kind: "page"; key: string };
  }[] = [
    {
      title: "¿Cómo quieres empezar?",
      help: "Para calcular el costo de una receta basta con el precio de un ingrediente.",
      example: "Una bolsa de harina de 1 kg cuesta $2. Registra 1000 g y $2 por la bolsa completa.",
      label: "Anotar solo el precio",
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
      label: unlinked.length ? "Vincular una receta" : "Crear mi primer producto",
      done: !!ready.length,
      action:
        unlinked.length > 1
          ? { kind: "page", key: "product" }
          : unlinked.length
            ? { kind: "link", product: unlinked[0] }
            : { kind: "product", recipe: recipes.length === 1 ? recipes[0].id : undefined },
    },
    {
      title: "¿Cuánto cobrarías?",
      help: "Elige qué te pidieron y cuántos quieren. Verás cuánto te cuesta y cuánto ganas antes de guardar.",
      example: "Para vender 3 cajas de 4 brownies, escribe 3 en cantidad y el precio de una sola caja.",
      label: ready.length === 1 ? "Calcular mi precio" : "Calcular una venta",
      done: !!quotes.length,
      action: ready.length === 1 ? { kind: "quote", product: ready[0] } : { kind: "quote" },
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
  const labels = ["Ingrediente", "Receta", "Producto", "Cotización", "Pedido"];
  return {
    ...steps[index],
    mode:
      (data.activity !== "preparations" || data.stock?.manualProducts) && !products.length && !recipes.length && !data.offers.length && !quotes.length
        ? ("choose" as const)
        : ("make" as const),
    step: index + 1,
    total: steps.length,
    milestones: steps.map(({ done }, i) => ({ done, label: labels[i] })),
  };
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

// Construye las etiquetas solo al empezar a buscar. El índice pertenece a
// esta lista y se descarta al cambiar de datos o salir de la pantalla.
export function indexedSearch<T>(rows: T[], label: (row: T) => string) {
  let labels: string[] | undefined;
  return (term: string) => {
    const words = normalize(term).split(/\s+/);
    if (!words[0]) return rows;
    const index = labels ??= rows.map((row) => normalize(label(row)));
    return rows.filter((_, i) => words.every((word) => index[i].includes(word)));
  };
}

export function historySearch(orders: Order[], customers: Workshop["customers"]) {
  const closed = orders.filter((order) => !openOrder(order));
  const rows = saleRows(closed).reverse();
  let search: ((term: string) => Order[]) | undefined;
  return (term: string) => {
    if (!term.trim()) return rows;
    if (!search) {
      const people = new Map(customers.map((c) => [c.id, c.name + " " + c.phone]));
      const key = (o: Order) => o.cart ?? o.quote;
      const labels = new Map<string, string[]>();
      for (const o of closed) {
        const id = key(o);
        const day = o.delivery.slice(0, 10);
        if (!labels.has(id)) labels.set(id, [people.get(o.customer) ?? "", day, day.split("-").reverse().join("/")]);
        labels.get(id)!.push(o.product);
      }
      search = indexedSearch(rows, (row) => labels.get(key(row))!.join(" "));
    }
    return search(term);
  };
}

// Una venta puede incluir líneas que no pasaron el filtro de la agenda.
// El detalle y el saldo siempre se reconstruyen con la venta completa.
export function orderIndex({ orders, quotes, customers }: Pick<Workshop, "orders" | "quotes" | "customers">) {
  const carts = new Map<string, Order[]>();
  for (const order of orders) {
    if (!order.cart) continue;
    const lines = carts.get(order.cart);
    if (lines) lines.push(order);
    else carts.set(order.cart, [order]);
  }
  return {
    carts,
    plans: new Map(quotes.map(q => [q.id, q.snapshot])),
    names: new Map(customers.map(c => [c.id, c.name])),
  };
}
