import { latest, numberField, type Product, type Offer } from "./model";
import { listPrice } from "./simulation";

export type ReceiptLine = { offer: string; units: number; cents: number };
export type PurchaseReceipt = { version: number; received?: ReceiptLine[] };

export function receivedProducts(lines: ReceiptLine[], offers: Offer[], products: Product[]) {
  const totals = new Map<string, ReceiptLine>();
  for (const line of lines) {
    const prior = totals.get(line.offer);
    totals.set(line.offer, {
      offer: line.offer,
      units: line.units + (prior?.units ?? 0),
      cents: line.cents + (prior?.cents ?? 0),
    });
  }
  const sources = new Map(offers.filter((o) => o.unit === "u").map((o) => [o.id, o]));
  const linked = new Map<string, Product[]>();
  const manual: Product[] = [];
  for (const product of latest(products)) {
    if (product.stockOffer) {
      const list = linked.get(product.stockOffer) ?? [];
      list.push(product);
      linked.set(product.stockOffer, list);
    } else if (!product.recipe && product.portions === 1) manual.push(product);
  }
  return {
    manual,
    rows: Array.from(totals.values()).flatMap((line) => {
      const source = sources.get(line.offer);
      return source && line.units > 0 ? [{ line, source, products: linked.get(line.offer) ?? [] }] : [];
    }),
  };
}

export function resaleEstimate(line: ReceiptLine, packaging: string, price: string) {
  if (!Number.isSafeInteger(line.units) || line.units < 1 || line.cents < 0) return null;
  try {
    const pack = numberField(packaging, "Empaque", true, 0);
    const total = line.cents + pack * line.units;
    if (!Number.isSafeInteger(total * 100)) return null;
    const cost = Math.round(total / line.units);
    const suggested = listPrice(total, line.units, 0, 30);
    let profit: number | null = null;
    try {
      const sale = numberField(price, "Precio", true);
      profit = sale - cost;
    } catch {
      /* El precio aún se está escribiendo. */
    }
    return {
      cost,
      suggested: suggested <= 10000000 ? suggested : null,
      profit,
    };
  } catch {
    return null;
  }
}
