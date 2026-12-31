import { initialSection, shortcuts } from "./shortcuts";
import { expect, it } from "vitest";
import { orderIndex, businessTabs, moreSections, overview, sections, indexedSearch, searchRows } from "./navigation";
import type { Workshop, Product } from "./model";
import type { Order } from "./orders";

const sample: Order = {
  quote: "q",
  customer: "c",
  status: "confirmed",
  starts: "2026-12-27T11:00",
  finishes: "2026-12-27T12:00",
  delivery: "2026-12-27T12:30",
  buffer: 30,
  notes: "",
  quantity: 1,
  product: "Pan",
  sale: 300,
  entries: [],
};
it("oculta inventario y mantiene compras y recetas accesibles sin duplicar pestañas", () => {
  const shop = { activity: "preparations", recipes: [], cash: {}, stock: { inventoryMode: "off" } } as unknown as Workshop;
  const keys = [...businessTabs(shop).map(([key]) => key), ...moreSections(shop).flatMap(group => group.items.map(([key]) => key))];
  expect(keys).not.toContain("stock");
  expect(keys).toContain("purchases");
  expect(keys).toContain("recipe");
  expect(new Set(keys).size).toBe(keys.length);
});
const empty = { offers: [], recipes: [], products: [], quotes: [], orders: [] };
it("solo ofrece empezar por venta directa cuando se habilitan los productos sin receta", () => {
  const shop = { ...empty, activity: "preparations" as const };
  expect(overview(shop).setup?.mode).toBe("make");
  expect(overview({ ...shop, stock: { manualProducts: true } }).setup?.mode).toBe("choose");
});
it("guía el primer pedido sin saltar el vínculo de la receta", () => {
  expect(overview(empty).setup?.step).toBe(1);
  const inputs = { ...empty, offers: [{}] as Workshop["offers"] };
  expect(overview(inputs).setup?.step).toBe(2);
  const recipes = { ...inputs, recipes: [{ id: "r", family: "r", revision: 1 }] as Workshop["recipes"] };
  expect(overview(recipes).setup?.step).toBe(3);
  const p = { id: "1", recipe: "r", family: "p", revision: 1 } as Product;
  expect(
    overview({ ...recipes, products: [p, { ...p, id: "2", revision: 2, recipe: null }] }).setup?.step,
  ).toBe(3);
  const products = { ...recipes, products: [p] };
  expect(overview(products).setup?.step).toBe(4);
  expect(
    overview({
      ...products,
      quotes: [{ id: "q" }] as Workshop["quotes"],
      orders: [{ ...sample, status: "cancelled" }],
    }).setup?.step,
  ).toBe(4);
  expect(overview({ ...products, quotes: [{}] as Workshop["quotes"] }).setup?.step).toBe(5);
});
it("cuenta una sola entrega por carrito y conserva saldos de entregados y anticipos", () => {
  const o = { cart: "g", status: "confirmed", sale: 200, entries: [{ cents: 50 }] } as Order;
  const result = overview({
    ...empty,
    orders: [
      { ...o, status: "cancelled" },
      o,
      { ...o, sale: 700 },
      { ...o, cart: null, status: "delivered" },
    ],
  });
  expect(result).toMatchObject({ count: 1, due: 950, delivered: 150, setup: null });
  expect(result.next).toBe(o);
});
it("solo ofrece áreas activas para el negocio", () => {
  const keys = sections({}).flatMap((g) => g.items.map((i) => i[0]));
  expect(keys).toHaveLength(9);
  expect(sections({}).every(({ items }) => items.length > 0)).toBe(true);
  expect(keys).toContain("suppliers");
  expect(keys).toContain("purchases");
  expect(keys).not.toContain("cash");
  expect(keys).not.toContain("catalog");
  expect(sections({ localCatalog: true }).flatMap((g) => g.items.map((i) => i[0]))).toContain("catalog");
});
it("busca por palabras sin importar el orden, las tildes o la página", () => {
  const all = Array.from({ length: 1000 }, (_, i) => "Proveedor " + i);
  all.push("Azúcar · Cañaveral");
  expect(searchRows(all, "  cana AZUCAR ", (x) => x)).toEqual(["Azúcar · Cañaveral"]);
  expect(searchRows(all, "  ", (x) => x)).toBe(all);
});

it("prioriza la entrega abierta más antigua aunque los pedidos lleguen desordenados", () => {
  const order = sample;
  const first = { ...order, delivery: "2026-12-26T14:00" };
  const orders: Order[] = [
    order,
    { ...first, delivery: "2026-12-26T15:00" },
    { ...first, delivery: "2026-12-25T09:00", status: "delivered" },
    first,
  ];
  expect(overview({ ...empty, orders })).toMatchObject({ count: 3, next: first, due: 1200 });
  expect(orders[0]).toBe(order);
});

it("mantiene el saldo de un pedido entregado sin anunciar una entrega pendiente", () => {
  const order: Order = { ...sample, status: "delivered", sale: 250 };
  expect(overview({ ...empty, orders: [order] })).toMatchObject({
    count: 0,
    due: 250,
    delivered: 250,
    next: undefined,
  });
});

it("solo abre secciones disponibles para cualquier negocio desde Inicio", () => {
  const visible = sections({}).flatMap((group) => group.items.map(([key]) => key));
  for (const [key] of shortcuts) {
    expect(visible).toContain(key);
    expect(initialSection(key)).toBe(key);
  }
  for (const input of [undefined, "catalog", "cash", ["order", "quote"], "unknown"]) {
    expect(initialSection(input)).toBe("results");
  }
});

it("abre directamente el siguiente formulario y pide elegir si hay varias opciones", () => {
  const recipe = { id: "r", family: "r", revision: 1 } as Workshop["recipes"][number];
  const product = { id: "p", family: "p", revision: 1, recipe: "r" } as Product;
  const base = { ...empty, offers: [{}] as Workshop["offers"], recipes: [recipe] };
  expect(overview(base).setup?.action).toEqual({ kind: "product", recipe: "r" });
  const data = { ...base, products: [product] };
  expect(overview(data).setup?.action).toEqual({ kind: "quote", product });
  const other = { ...product, family: "otra", id: "p2" };
  expect(overview({ ...data, products: [product, other] }).setup?.action).toEqual({
    kind: "quote",
  });
  const web = { id: "web", webRequest: true } as Workshop["quotes"][number];
  const manual = { id: "manual" } as Workshop["quotes"][number];
  expect(overview({ ...data, quotes: [web] }).setup?.step).toBe(4);
  expect(overview({ ...data, quotes: [web, manual] }).setup?.action).toEqual({
    kind: "create",
    quote: manual,
  });
  expect(overview({ ...data, orders: [sample] }).setup).toBeNull();
});

it("ofrece una primera venta directa sin exigir una receta a quien revende", () => {
  expect(overview(empty).setup?.mode).toBe("choose");
  const old = { id: "old", family: "shirt", name: "Camiseta", revision: 1, recipe: null } as Product;
  const current = { ...old, id: "new", revision: 2 };
  const data = { ...empty, offers: [{}] as Workshop["offers"], products: [old, current] };
  expect(overview(data).setup).toMatchObject({
    mode: "direct",
    step: 2,
    total: 2,
    action: { kind: "sell", product: "new" },
  });
  const second = { ...old, id: "cap", family: "cap" };
  expect(overview({ ...data, products: [current, second] }).setup?.action).toEqual({
    kind: "sell",
    product: undefined,
  });
  expect(overview({ ...data, orders: [{ ...sample, status: "delivered" }] }).setup).toBeNull();
  expect(overview({ ...data, orders: [{ ...sample, status: "cancelled" }] }).setup?.mode).toBe("direct");
});

it("no propone asociar una receta a un producto que ya descuenta compras", () => {
  const data = {
    ...empty,
    offers: [{}] as Workshop["offers"],
    recipes: [{ id: "r", family: "r", revision: 1 }] as Workshop["recipes"],
    products: [{ id: "p", family: "p", revision: 1, recipe: null, stockOffer: "ref" } as Product],
  };
  expect(overview(data).setup?.action).toEqual({ kind: "product", recipe: "r" });
});

it("mantiene la guía de repostería desde el primer ingrediente hasta la presentación", () => {
  const pastry = { ...empty, activity: "preparations" as const };
  expect(overview(pastry).setup).toMatchObject({ mode: "make", action: { kind: "offer" } });
  const bought = { ...pastry, offers: [{ id: "eggs", unit: "u" }] as Workshop["offers"] };
  expect(overview(bought).setup).toMatchObject({ mode: "make", action: { kind: "recipe" } });
  const prepared = { ...bought, recipes: [{ id: "cake", family: "cake", revision: 1 }] as Workshop["recipes"] };
  expect(overview(prepared).setup?.action).toEqual({ kind: "product", recipe: "cake" });
  expect(overview({ ...empty, activity: null }).setup?.mode).toBe("choose");
});

it("mantiene cada sección disponible una sola vez entre la barra y Más", () => {
  for (const data of [
    { activity: "preparations" as const, recipes: [] },
    { recipes: [] },
    { recipes: [{}] as Workshop["recipes"], localCatalog: true, cash: {} as Workshop["cash"] },
  ]) {
    const tabs: string[] = businessTabs(data).map(([key]) => key);
    const extra = moreSections(data).flatMap(({ items }) => items.map(([key]) => key));
    expect(extra).toContain(tabs.includes("recipe") ? "product" : "recipe");
    expect(extra.filter((key) => tabs.includes(key))).toEqual([]);
    const all = sections(data).flatMap(({ items }) => items.map(([key]) => key));
    expect([...tabs, ...extra].sort()).toEqual(["results", "more", ...all].sort());
  }
});

it("prioriza Caja en repostería y deja Recetas junto a Productos en Más", () => {
  const cash = {} as NonNullable<Workshop["cash"]>;
  const pastry = { activity: "preparations" as const, recipes: [], cash };
  expect(businessTabs(pastry).map(([key]) => key)).toEqual(["results", "order", "cash", "stock", "more"]);
  const extra = moreSections(pastry).flatMap(({ items }) => items.map(([key]) => key));
  expect(extra).not.toContain("cash");
  expect(extra).not.toContain("insights");
  expect(moreSections(pastry).map(({ name }) => name)).not.toContain("Finanzas");
  expect(extra).toContain("recipe");
  expect(businessTabs({ ...pastry, cash: undefined })[2][0]).toBe("recipe");
  expect(businessTabs({ recipes: [], cash })[2][0]).toBe("product");
  expect(businessTabs({ recipes: [{}] as Workshop["recipes"], cash })[2][0]).toBe("cash");
});

it("prepara las etiquetas al buscar y las reutiliza entre pulsaciones", () => {
  const labels = ["Harina · Molino Sur", "Azúcar · Cañaveral"];
  let reads = 0;
  const search = indexedSearch(labels, (label) => {
    reads++;
    return label;
  });
  expect(search(" ")).toBe(labels);
  expect(reads).toBe(0);
  expect(search("har")).toEqual([labels[0]]);
  expect(search("sur harina")).toEqual([labels[0]]);
  expect(search("caña azucar")).toEqual([labels[1]]);
  expect(search("")).toBe(labels);
  expect(reads).toBe(2);
});

it("reúne todas las líneas del carrito aunque el listado solo muestre un pedido", () => {
  const orders = Array.from({ length: 1000 }, (_, i) => ({ ...sample, quote: String(i), cart: "c" + i % 100 }));
  const index = orderIndex({ orders, quotes: [{ id: "999", snapshot: { units: 3 } }],
    customers: [{ id: "a", name: "Cliente" }] } as unknown as Workshop);
  expect(index.carts.get("c99")).toEqual(orders.filter(o => o.cart === "c99"));
  expect(index.plans.get("999")).toEqual({ units: 3 });
  expect(index.names.get("a")).toBe("Cliente");
});
