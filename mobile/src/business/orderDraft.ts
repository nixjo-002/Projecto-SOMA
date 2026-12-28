import { money, type Quote, type Workshop } from "./model";
import type { Customer } from "./orders";
import { localFiles, readText, writeText } from "../offline/files";

export type OrderQuote = Workshop["quotes"][number] & {
  previousCost?: number;
  input?: { product: string; extra?: Quote["extra"]; photo?: string; expectedCost: number; save: true };
};

export const priceKey = (shop: string, id: string) => "price-" + shop + "-" + id;

type Delivery = { customer: string; creating: boolean; name: string; day: string; hour: string };
export type PendingOrder = { quote: OrderQuote; hint: string };

export function orderDraftPayload(direct: boolean, initial: object, current: object) {
  const payload = JSON.stringify(current);
  return direct || payload !== JSON.stringify(initial) ? payload : null;
}

export function orderPreviewInput(quote: OrderQuote) {
  if (!quote.input) throw new Error("Solo puedes recalcular un pedido en borrador.");
  return { ...quote.input, photo: undefined, expectedCost: undefined, save: false };
}

export function replaceDraftCost(quote: OrderQuote, snapshot: Quote): OrderQuote {
  if (!quote.input || snapshot.product.id !== quote.input.product ||
      snapshot.quantity !== quote.snapshot.quantity || snapshot.sale !== quote.snapshot.sale)
    throw new Error("El producto o el precio cambiaron. Revisa el pedido antes de guardar.");
  return {
    ...quote,
    previousCost: quote.snapshot.cost,
    snapshot,
    input: { ...quote.input, expectedCost: snapshot.cost },
  };
}

function draftHint(quote: OrderQuote, details: Partial<Delivery>, customers: Customer[]) {
  const client = details.creating ? details.name?.trim() : customers.find((c) => c.id === details.customer)?.name;
  const day = details.day?.split("-").reverse().join("/");
  const units = quote.snapshot.quantity + " × " + money(quote.snapshot.price);
  return [client, day, details.hour, units].filter(Boolean).join(" · ");
}

export async function pendingOrders(user: string, shop: string, orders: Workshop["orders"], customers: Customer[] = []) {
  const drafts: PendingOrder[] = [];
  const prefix = priceKey(shop, "");
  for (const key of localFiles(user, prefix)) {
    const id = key.slice(prefix.length);
    const details = "order-" + shop + "-" + id;
    if (orders.some((o) => o.quote === id)) {
      await writeText(user, key, null);
      await writeText(user, details, null);
      continue;
    }
    const raw = await readText(user, key, true);
    if (!raw) continue;
    const quote = JSON.parse(raw) as OrderQuote;
    if (quote.id === id && quote.input && quote.input.product === quote.snapshot?.product?.id) {
      const rawDetails = await readText(user, details, true);
      const delivery = rawDetails ? JSON.parse(rawDetails) : {};
      drafts.push({ quote, hint: draftHint(quote, delivery, customers) });
    }
  }
  return drafts.sort((a, b) => b.quote.created_at.localeCompare(a.quote.created_at));
}
