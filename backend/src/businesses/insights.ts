import { BadRequestException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';

type Delivery = {
  family: string;
  name: string;
  quantity: number;
  sale: number;
  cost: number | null;
};
type Price = {
  name: string;
  supplier: string;
  unit: string;
  current: number;
  previous: number | null;
  day: string;
  prior: string | null;
};
type Waste = { recipe: string; name: string; discarded: number; keep: number };
type Month = {
  saleCount?: number;
  delivered: Delivery[] | null;
  undated: number;
  collected: number;
  refunds: number;
  commercial?: number;
  purchases: number;
  losses: number;
  cancelledCost: number;
  prices: Price[] | null;
  waste: Waste[] | null;
};

export function summarize(m: Month) {
  const products = new Map<
    string,
    Delivery & { cost: number; profit: number }
  >();
  let sales = 0,
    measured = 0,
    cost = 0,
    missing = 0;
  for (const order of m.delivered ?? []) {
    sales += order.sale;
    if (order.cost === null) {
      missing++;
      continue;
    }
    measured += order.sale;
    cost += order.cost;
    const item = products.get(order.family) ?? {
      ...order,
      quantity: 0,
      sale: 0,
      cost: 0,
      profit: 0,
    };
    item.quantity += order.quantity;
    item.sale += order.sale;
    item.cost += order.cost;
    item.profit = item.sale - item.cost;
    products.set(order.family, item);
  }
  const waste = new Map<string, Waste>();
  for (const line of m.waste ?? []) {
    if (!line.discarded && !line.keep) continue;
    const item = waste.get(line.recipe) ?? {
      recipe: line.recipe,
      name: line.name,
      keep: 0,
      discarded: 0,
    };
    item.discarded += line.discarded;
    item.keep += line.keep;
    waste.set(line.recipe, item);
  }
  return {
    sales,
    measured,
    cost,
    missing,
    undated: m.undated,
    count: m.delivered?.length ?? 0,
    profit: measured - cost,
    collected: m.collected,
    refunds: m.refunds,
    commercial: m.commercial ?? 0,
    purchases: m.purchases,
    losses: m.losses,
    cancelledCost: m.cancelledCost,
    products: [...products.values()].sort(
      (a, b) => b.profit - a.profit || b.sale - a.sale,
    ),
    waste: [...waste.values()].sort((a, b) => b.discarded - a.discarded),
    prices: m.prices ?? [],
  };
}

// Un solo corte de PostgreSQL. Los anticipos, bajas y cierres tienen fechas propias.
// El precio pagado se expresa por kg, litro o unidad, incluso al cambiar de envase.
export async function monthlyInsights(
  pool: Pool | PoolClient,
  id: string,
  month: string,
) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))
    throw new BadRequestException('Mes no válido.');
  const {
    rows: [row],
  } = await pool.query<Month>(
    `
 WITH bounds AS (
   SELECT $2::date::timestamp AT TIME ZONE 'America/Guayaquil' AS lo,
          ($2::date+interval '1 month') AT TIME ZONE 'America/Guayaquil' AS hi
 ), closed AS (
   SELECT o.*,q.snapshot,p.family
   FROM business_orders o JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
   JOIN business_products p ON p.business_id=o.business_id AND p.id=q.product
   CROSS JOIN bounds WHERE o.business_id=$1 AND o.completed_at>=lo AND o.completed_at<hi
 ), receipts AS (
   SELECT cents, commercial FROM business_collections CROSS JOIN bounds
   WHERE business_id=$1 AND created_at>=lo AND created_at<hi
 ), events AS (
   SELECT * FROM (SELECT business_id,kind,detail,version,quote,
 coalesce((detail->>'purchased')::date::timestamp AT TIME ZONE 'America/Guayaquil',created_at) AS created_at
 FROM business_stock_events) stock CROSS JOIN bounds
   WHERE business_id=$1 AND created_at>=lo AND created_at<hi
 ), purchase AS (
   SELECT version,created_at,detail->>'name' AS name,detail->>'supplier' AS supplier,
     detail->>'unit' AS unit,
     (detail->>'cents')::numeric * CASE WHEN detail->>'unit'='u' THEN 100 ELSE 100000 END
       / (detail->>'amount')::numeric AS price
   FROM (SELECT business_id,kind,detail,version,
 coalesce((detail->>'purchased')::date::timestamp AT TIME ZONE 'America/Guayaquil',created_at) AS created_at
 FROM business_stock_events) stock CROSS JOIN bounds
   WHERE business_id=$1 AND kind='purchase' AND created_at<hi
 ), history AS (
   SELECT *,row_number() OVER w AS position,lead(price) OVER w AS previous,
      lead(created_at) OVER w AS prior
   FROM purchase WINDOW w AS (PARTITION BY lower(name),lower(supplier),unit ORDER BY created_at DESC,version DESC)
 )
 SELECT
   (SELECT jsonb_agg(jsonb_build_object('family',family,'name',snapshot#>>'{product,name}',
      'quantity',snapshot->'quantity','sale',(snapshot->>'sale')::bigint-discount,'cost',production#>'{result,total}')
      ORDER BY completed_at DESC,quote)
    FROM closed WHERE status='delivered') AS delivered,
   (SELECT count(DISTINCT coalesce(sale_cart,quote))::int FROM closed WHERE status='delivered') AS "saleCount",
   (SELECT count(*)::int FROM business_orders WHERE business_id=$1 AND status='delivered' AND completed_at IS NULL) AS undated,
   (SELECT coalesce(sum(cents),0) FROM receipts WHERE cents>0)::float8 AS collected,
   (SELECT coalesce(-sum(cents),0) FROM receipts WHERE commercial)::float8 AS commercial,
   (SELECT coalesce(-sum(cents),0) FROM receipts WHERE cents<0)::float8 AS refunds,
   (SELECT coalesce(sum((detail->>'cents')::bigint),0) FROM events WHERE kind='purchase')::float8 AS purchases,
   (SELECT coalesce(sum((detail->>'cents')::bigint),0) FROM events WHERE kind='discard')::float8 AS losses,
   (SELECT coalesce(sum(coalesce((c.production#>>'{cancellation,cost}')::bigint,(c.production#>>'{result,total}')::bigint,(e.detail->>'cents')::bigint)),0)
    FROM closed c JOIN business_stock_events e USING(business_id,quote)
    WHERE c.status='cancelled' AND e.kind='start')::float8 AS "cancelledCost",
   (SELECT jsonb_agg(jsonb_build_object('name',name,'supplier',supplier,'unit',unit,
     'current',price,'previous',previous,
     'day',to_char(created_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY'),
     'prior',to_char(prior AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY')) ORDER BY name,supplier,unit)
    FROM history CROSS JOIN bounds WHERE position=1 AND created_at>=lo) AS prices,
   (SELECT jsonb_agg(line) FROM events e JOIN business_orders o USING(business_id,quote)
    CROSS JOIN LATERAL jsonb_array_elements(o.production#>'{result,results}') AS line
    WHERE e.kind='finish') AS waste
 `,
    [id, month + '-01'],
  );
  return { ...summarize(row), saleCount: row.saleCount };
}
