import { currentBusinessId } from './business-context';
import { BadRequestException } from '@nestjs/common';
import type { Pool } from 'pg';
import type { VisitDto } from './dto/catalog.dto';

export async function recordVisit(pool: Pool, code: string, d: VisitDto) {
  const result = await pool.query(
    `INSERT INTO business_catalog_visits AS v (business_id,visit,seen,added)
 SELECT business_id,$2,$3::uuid[],$4::uuid[] FROM business_catalogs
 WHERE code=$1 AND enabled AND version=$5 AND products @> $3::uuid[] AND $3::uuid[] @> $4::uuid[]
 ON CONFLICT(business_id,visit) DO UPDATE SET
 seen=ARRAY(SELECT DISTINCT unnest(v.seen||excluded.seen)),
 added=ARRAY(SELECT DISTINCT unnest(v.added||excluded.added))
 WHERE NOT(v.seen @> excluded.seen AND v.added @> excluded.added)
 `,
    [code, d.visit, d.seen, d.added, d.version],
  );
  return { recorded: !!result.rowCount };
}
export async function catalogStats(db: Pool, owner: string, days: number) {
  if (![7, 30, 90].includes(days))
    throw new BadRequestException('Periodo inválido.');
  const {
    rows: [summary],
  } = await db.query<{
    visits: number;
    baskets: number;
    converted: number;
    requests: number;
    confirmed: number;
    amount: number;
    products: unknown[];
    campaigns: unknown[];
  }>(
    `
 WITH shop AS (SELECT ${currentBusinessId} AS id), period AS (SELECT ((now() AT TIME ZONE 'America/Guayaquil')::date-($2::int-1))::timestamp AT TIME ZONE 'America/Guayaquil' AS start),
 visits AS (SELECT * FROM business_catalog_visits WHERE business_id=(SELECT id FROM shop) AND created_at>=(SELECT start FROM period)),
 requests AS (
 SELECT i.product,coalesce(i.cart,i.id) AS ticket,i.visit,i.promo_kind,
 (i.list_price-i.price)::bigint*i.quantity AS saved,
 CASE WHEN o.status<>'cancelled' THEN i.price::bigint*i.quantity-o.discount END AS amount
 FROM business_inquiries i LEFT JOIN business_orders o ON NOT i.archived AND o.business_id=i.business_id AND o.quote=i.quote
 WHERE i.business_id=(SELECT id FROM shop) AND i.created_at>=(SELECT start FROM period)
 ),
 views AS (SELECT product,count(*) AS views,count(*) FILTER(WHERE product=ANY(added)) AS adds FROM visits CROSS JOIN LATERAL unnest(seen) AS product GROUP BY product),
 popular AS (SELECT p.name,v.views,v.adds FROM views v JOIN business_products p ON p.business_id=(SELECT id FROM shop) AND p.id=v.product ORDER BY v.views DESC,v.adds DESC,p.name,p.id LIMIT 10),
 promos AS (SELECT promo_kind AS kind,count(distinct ticket) AS requests,count(distinct ticket) FILTER(WHERE amount IS NOT NULL) AS confirmed,sum(saved) AS savings,coalesce(sum(amount),0) AS amount FROM requests WHERE promo_kind IS NOT NULL GROUP BY promo_kind ORDER BY requests DESC,promo_kind)
 SELECT (SELECT count(*)::int FROM visits) AS visits,
 (SELECT count(*)::int FROM visits WHERE cardinality(added)>0) AS baskets,
 (SELECT count(*)::int FROM visits WHERE visit IN (SELECT visit FROM requests)) AS converted,
 count(distinct ticket)::int AS requests,
 (count(distinct ticket) FILTER(WHERE amount IS NOT NULL))::int AS confirmed,
 coalesce(sum(amount),0)::float8 AS amount,
 coalesce((SELECT json_agg(popular) FROM popular),'[]') AS products,
 coalesce((SELECT json_agg(promos) FROM promos),'[]') AS campaigns FROM requests`,
    [owner, days],
  );
  return summary;
}
