import { numberField, type Offer, type Workshop } from "./model";
export type Lot = {
  expiry?: string | null;
  id: string;
  offer: string | null;
  purchasedOffer?: string | null;
  recipe: string | null;
  remaining: number;
  value: number;
  created: string;
};
export function stockValue(lots: readonly Pick<Lot, "offer" | "value">[]) {
  let supplies = 0;
  let prepared = 0;
  let count = 0;
  for (const lot of lots) {
    if (lot.offer) {
      supplies += lot.value;
      count++;
    } else prepared += lot.value;
  }
  return { supplies, prepared, count, total: supplies + prepared };
}

// Solo la API decide qué versiones de precio comparten existencias.
type Versions = Record<string, string>;
export function stockId(stock: Pick<Stock, "versions">, id: string) {
  return stock.versions?.[id] ?? id;
}
export type PurchaseShortcut = {
  offer: string;
  size: number;
  unit: string;
  day: string;
  packs: number;
  cents: number;
};

export function purchaseFields({ packs, cents }: PurchaseShortcut) {
  return { quantity: String(packs), price: (cents / 100).toFixed(2) };
}

export function lastPurchases(stock: Pick<Stock, "recentPurchases" | "versions">, offers: Workshop["offers"]) {
  const available = new Map(offers.map((o) => [o.id, o]));
  const result = new Map<string, PurchaseShortcut>();
  for (const item of stock.recentPurchases ?? []) {
    const id = stockId(stock, item.offer);
    const offer = available.get(id);
    if (!offer || offer.size !== item.size || offer.unit !== item.unit) continue;
    if (!Number.isInteger(item.packs) || item.packs < 1 || item.packs > 100000 ||
        !Number.isInteger(item.cents) || item.cents < 1 || item.cents > 1e10 ||
        !/^20\d\d-\d\d-\d\d$/.test(item.day)) continue;
    const previous = result.get(id);
    if (!previous || previous.day < item.day) result.set(id, item);
  }
  return result;
}

export type Stock = {
  recentPurchases?: PurchaseShortcut[];
  inventoryMode?: "off" | "flexible" | "strict";
  manualProducts?: boolean;
  inventoryStrict?: boolean;
  pausedAt?: string | null;
  versions?: Versions;
  openings?: string[];
  invoiceAliases?: import("./invoice").Alias[];
  today?: string;
  usage?: Record<string, number>;
  losses?: number;
  supplies?: import("./supplyOrders").SupplyOrder[];
  version: number;
  lots: Lot[];
  events: {
    version: number;
    kind: "count" | "return" | "opening" | "purchase" | "discard" | "start" | "finish";
    created: string;
    detail: {
      before?:number; after?:number;
      batches?: number;
      counter?: boolean;
      units?: number;
      portions?: number;
      name: string;
      cents: number;
      reason?: string;
      amount?: number;
      prepared?: boolean;
      unit?: string;
      supplier?: string;
      invoice?: string;
      purchased?: string;
      paid?: number;
    };
  }[];
};
export type Outcome = {
  extraCost?: number;
  total: number;
  profit: number;
  variance: number;
  reused: number;
  materials: number;
  labor: number;
  extras: number;
  packaging: number;
  retained: number;
  results: { recipe: string; name: string; keep: number; discarded: number; untracked?: number; held: number }[];
};
export type Run = {
  withoutStock?: boolean;
  cancellation?: {cost:number; returned:number; usedPercent:number};
  extraCost?: number;
  counter?: "stock" | "external";
  estimated: number;
  packaging: number;
  result?: Outcome;
  steps: {
    recipe: string;
    name: string;
    revision: number;
    required: number;
    fresh: number;
    batches: number;
    produced: number;
    active: number;
    extras: number;
    supplies: {
      offer: string;
      name: string;
      supplier: string;
      unit: string;
      amount: number;
      missing: number;
    }[];
  }[];
};
export function rawAmount(text: string, unit: string, label: string) {
  return unit === "u"
    ? numberField(text, label, false, 1, 1e12) * 100
    : numberField(text, label, true, 1, 1e14);
}
// Se consumen copias de los lotes, primero los que vencen antes.
export function stockQueue(stock: Stock) {
  const lists = new Map<string, Lot[]>();
  for (const lot of stock.lots) {
    if (!lot.offer) continue;
    const id = stockId(stock, lot.offer);
    const list = lists.get(id) ?? [];
    list.push({ ...lot });
    lists.set(id, list);
  }
  for (const list of lists.values())
    list.sort((a, b) => (b.expiry ?? "9999").localeCompare(a.expiry ?? "9999"));
  return (id: string, date: string, needed: number) => {
    const list = lists.get(stockId(stock, id));
    const day = stock.today && date < stock.today ? stock.today : date;
    while (list?.length && needed > 0) {
      const lot = list[list.length - 1];
      if (lot.expiry && lot.expiry < day) {
        list.pop();
        continue;
      }
      const take = Math.min(needed, lot.remaining);
      needed -= take;
      lot.remaining -= take;
      if (!lot.remaining) list.pop();
    }
    return needed;
  };
}
export function netPurchases({ stock, purchases }: Pick<Workshop, "stock" | "purchases">) {
  if (stock.inventoryMode === "off") purchases = {};
  const take = stockQueue(stock);
  const balances = new Map<string, number>();
  type Day = Workshop["purchases"][string];
  const days: Record<
    string,
    Omit<Day, "items"> & { items: (Day["items"][number] & { shortage: number })[] }
  > = {};
  for (const date of Object.keys(purchases).sort()) {
    const day = purchases[date];
    const grouped = new Map<string, Day["items"][number]>();
    for (const line of day.items) {
      const id = stockId(stock, line.id);
      const prior = grouped.get(id);
      const item = !prior || line.id === id ? line : prior;
      grouped.set(id, { ...item, id, gross: (prior?.gross ?? 0) + line.gross });
    }
    const items = Array.from(grouped.values(), (item) => {
      const deficit = take(item.id, date, Math.round(item.gross * 100)) - (balances.get(item.id) ?? 0);
      const packs = Math.max(0, Math.ceil(deficit / (item.size * 100)));
      balances.set(item.id, packs * item.size * 100 - deficit);
      return { ...item, shortage: Math.max(0, deficit) / 100, packs, cost: packs * (item.cost / item.packs) };
    });
    days[date] = { ...day, items, total: items.reduce((sum, i) => sum + i.cost, 0) };
  }
  return days;
}

// Texto para llevar de compras. No incluye precios internos ni datos de clientes.
export function shoppingList(list: Workshop["purchases"][string]) {
  const suppliers = new Map<string, string[]>();
  for (const item of list.items) {
    if (item.packs <= 0) continue;
    const name = item.supplier.trim() || "Sin proveedor";
    const lines = suppliers.get(name) ?? [];
    lines.push("• " + item.name + " · " + item.packs + " × " + item.size + " " + item.unit);
    suppliers.set(name, lines);
  }
  return Array.from(suppliers, ([name, lines]) => [name, ...lines].join("\n")).join("\n\n");
}

// Las cantidades de inventario se guardan en centésimas, incluso para unidades enteras.
export function preparationUses(run: Run, fields: Record<string, string>) {
  return run.steps.flatMap((step) =>
    step.supplies.map((item) => ({
      recipe: step.recipe,
      offer: item.offer,
      amount: rawAmount(fields[step.recipe + item.offer] ?? String(item.amount / 100), item.unit, item.name),
    })),
  );
}

export function consumptionBalances(run: Run, stock: Stock, today: string, fields: Record<string, string>) {
  const needed = new Map<string, number>();
  for (const item of preparationUses(run, fields)) {
    const id = stockId(stock, item.offer);
    needed.set(id, (needed.get(id) ?? 0) + item.amount);
  }
  const available = new Map<string, number>();
  for (const lot of stock.lots) {
    if (!lot.offer || (lot.expiry && lot.expiry < today)) continue;
    const id = stockId(stock, lot.offer);
    available.set(id, (available.get(id) ?? 0) + lot.remaining);
  }
  return Array.from(needed, ([id, used]) => {
    const before = available.get(id) ?? 0;
    return {
      id,
      before: before / 100,
      used: used / 100,
      after: Math.max(0, before - used) / 100,
      shortage: Math.max(0, used - before) / 100,
    };
  });
}

export function missingSupplies(run: Run, stock: Stock, today: string, fields: Record<string, string>) {
  return consumptionBalances(run, stock, today, fields)
    .filter((r) => r.shortage > 0)
    .map(({ id, shortage }) => ({ id, shortage }));
}

export function purchaseTotals(quantity: string, price: string, size: number, unitCents: number) {
  const packs = numberField(quantity, "Paquetes", false, 1, 100000);
  const cents = numberField(
    price.trim() || ((unitCents * packs) / 100).toFixed(2),
    "Total de la compra",
    true,
    1,
    1e10,
  );
  return { packs, cents, amount: packs * size };
}

// Las versiones comparten existencias. Los sustitutos cuentan para la
// oferta de destino y las preparaciones ya están expresadas en porciones.
export function stockGroups(lots: Lot[], today: string, versions?: Versions) {
  const groups = new Map<
    string,
    { id: string; lots: Lot[]; quantity: number; value: number; expired: number }
  >();
  for (const lot of lots) {
    const id = lot.offer ? "offer:" + (versions?.[lot.offer] ?? lot.offer) : "recipe:" + (lot.recipe ?? lot.id);
    const row = groups.get(id) ?? { id, lots: [], quantity: 0, value: 0, expired: 0 };
    row.lots.push(lot);
    if (lot.expiry && lot.expiry < today) row.expired++;
    else {
      row.quantity += lot.remaining;
      row.value += lot.value;
    }
    groups.set(id, row);
  }
  return Array.from(groups.values(), (row) => ({
    ...row,
    quantity: row.quantity / (row.lots[0].offer ? 100 : 1),
  }));
}

export function purchaseBalance(lots: Lot[], today: string, offer: string, incoming: number, versions?: Versions) {
  const target = versions?.[offer] ?? offer;
  const current = lots.reduce(
    (sum, lot) => (lot.offer && (versions?.[lot.offer] ?? lot.offer) === target && (!lot.expiry || lot.expiry >= today) ? sum + lot.remaining : sum),
    0,
  );
  return { before: current / 100, after: (current + incoming * 100) / 100 };
}

export function lotIndex(data: Pick<Workshop, "offers" | "recipes">) {
  const offers = new Map(data.offers.map(o => [o.id, o]));
  const recipes = new Map(data.recipes.map(r => [r.id, r]));
  const detail = (lot: Lot) => lotDescription(lot, lot.offer ? offers.get(lot.offer) : undefined,
    lot.purchasedOffer ? offers.get(lot.purchasedOffer) : undefined,
    lot.recipe ? recipes.get(lot.recipe) : undefined);
  const label = (group: { lots: Lot[] }) => group.lots.map(lot => {
    const { name, origin } = detail(lot);
    return name + " " + origin;
  }).join(" ");
  return { offers, detail, label };
}

export function describeLot(data: Workshop, l: Lot) {
  const offer = data.offers.find((o) => o.id === l.offer);
  const actual = l.purchasedOffer && data.offers.find((o) => o.id === l.purchasedOffer);
  const recipe = data.recipes.find((r) => r.id === l.recipe);
  return lotDescription(l, offer, actual || undefined, recipe);
}

function lotDescription(l: Lot, offer?: Offer, actual?: Offer, recipe?: Workshop["recipes"][number]) {
  return {
    icon: offer?.icon,
    name: offer?.name ?? recipe?.name,
    origin: actual
      ? actual.supplier + " · Sustituye a " + offer?.supplier
      : (offer?.supplier ?? "Receta v" + recipe?.revision),
    unit: offer?.unit ?? "porciones",
    amount: l.recipe ? l.remaining : l.remaining / 100,
  };
}
