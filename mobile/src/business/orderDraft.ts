import type { Workshop } from "./model";
import { localFiles, readText, writeText } from "../offline/files";

export type OrderQuote = Workshop["quotes"][number] & {
  input?: { product: string; photo?: string; expectedCost: number; save: true };
};

export const priceKey = (shop: string, id: string) => "price-" + shop + "-" + id;

export async function pendingOrders(user: string, shop: string, orders: Workshop["orders"]) {
  const drafts: OrderQuote[] = [];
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
      drafts.push(quote);
    }
  }
  return drafts.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
