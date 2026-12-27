import { inquiryLabel, type Inquiry } from "./catalog";
import { stockId, stockQueue } from "./inventory";
import type { Quote, Workshop } from "./model";
import { laterDelivery, previewSlot, type Order, when } from "./orders";

export function deliveryHint(delivery: string, closed: string[], today: string, now = Date.now()) {
  const date = delivery.slice(0, 10);
  const late = Date.parse(delivery + ":00-05:00") <= now;
  const blocked = closed.includes(date);
  return {
    label: date === today ? "Hoy · " + delivery.slice(11) : when(delivery),
    warning: late
      ? "Ya pasó la hora. Acuerda otra entrega."
      : blocked
        ? "Día sin entregas. Acuerda otra fecha."
        : "",
  };
}

export function orderNotes(items: Inquiry[], products: Workshop["products"]) {
  if (items.every((i) => i.notes === items[0].notes)) return items[0].notes;
  return items
    .filter((i) => i.notes)
    .map((i) => inquiryLabel(i, products) + " · " + i.notes)
    .join("\n");
}

export function availableDelivery(
  slot: NonNullable<ReturnType<typeof previewSlot>>,
  orders: Order[],
  closed: string[],
  skip?: string,
  now = Date.now(),
) {
  let candidate = laterDelivery(slot, orders, skip, now);
  const blocked = new Set(closed);
  // Keep the requested time on the next open day, then check the workload again.
  while (blocked.has(candidate.slice(0, 10))) {
    const next = new Date(Date.parse(candidate.slice(0, 10) + "T00:00Z") + 86400000)
      .toISOString()
      .slice(0, 10);
    const shifted = previewSlot(
      next,
      slot.delivery.slice(11),
      (Date.parse(slot.finishes + "Z") - Date.parse(slot.starts + "Z")) / 60000,
      String((Date.parse(slot.delivery + "Z") - Date.parse(slot.finishes + "Z")) / 60000),
    );
    if (!shifted) return null;
    candidate = laterDelivery(shifted, orders, skip, now);
  }
  return candidate;
}

type Demand = { date: string; id: string; gross: number };
export function supplyCheck(data: Pick<Workshop, "stock" | "purchases">, plans: Quote[], start: string) {
  if (!plans.length || plans.some((p) => !p.shopping?.items.length)) return null;
  const ingredients = new Map<string, NonNullable<Quote["shopping"]>["items"][number]>();
  const added: Demand[] = [];
  let time = Date.parse(start + ":00Z");
  for (const plan of plans) {
    const date = new Date(time).toISOString().slice(0, 10);
    for (const item of plan.shopping!.items) {
      ingredients.set(stockId(data.stock, item.id), item);
      added.push({ date, id: stockId(data.stock, item.id), gross: item.gross });
    }
    time += plan.minutes * 60000;
  }
  const reserved = Object.entries(data.purchases).flatMap(([date, day]) =>
    day.items
      .filter((item) => ingredients.has(stockId(data.stock, item.id)))
      .map((item) => ({ date, id: stockId(data.stock, item.id), gross: item.gross })),
  );
  function deficits(rows: Demand[]) {
    const take = stockQueue(data.stock);
    const totals = new Map<string, number>();
    for (const row of rows.sort((a, b) => a.date.localeCompare(b.date))) {
      const missing = take(row.id, row.date, Math.round(row.gross * 100));
      totals.set(row.id, (totals.get(row.id) ?? 0) + missing);
    }
    return totals;
  }
  const combined = deficits([...reserved, ...added]);
  const baseline = deficits(reserved);
  return Array.from(ingredients, ([id, item]) => ({
    name: item.name,
    unit: item.unit,
    supplier: item.supplier,
    shortage: ((combined.get(id) ?? 0) - (baseline.get(id) ?? 0)) / 100,
  })).filter((item) => item.shortage > 0);
}

export function supplyWarning(result: ReturnType<typeof supplyCheck>) {
  if (result === null) return "Verifica los ingredientes antes de aceptar. ";
  if (!result.length) return "";
  const [first, ...more] = result;
  return (
    "Falta cubrir " +
    first.shortage +
    " " +
    first.unit +
    " de " +
    first.name +
    (more.length
      ? " y " + more.length + (more.length === 1 ? " ingrediente más" : " ingredientes más")
      : "") +
    ". "
  );
}
