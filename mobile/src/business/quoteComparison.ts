import type { Quote } from "./model";

export function quoteComparison(q: Pick<Quote, "sale" | "cost" | "quantity">) {
  const peak = Math.max(q.sale, q.cost, 1);
  return {
    loss: q.sale < q.cost,
    minimum: Math.ceil(q.cost / q.quantity),
    salePercent: (100 * q.sale) / peak,
    costPercent: (100 * q.cost) / peak,
  };
}
