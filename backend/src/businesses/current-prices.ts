import type { Pool } from 'pg';
import { replacementRecipes, type Offer } from './price-review';
import type { StoredRecipe } from './costing';

type Reference = Offer & {
  minimum: number;
  purchaseDay?: string | null;
  recordedCents?: number | null;
};

// La compra corresponde al paquete adquirido, incluso si su lote se asignó
// expresamente a otro proveedor como sustituto. No revalorizar el inventario.
export async function pricingOffers(
  db: Pick<Pool, 'query'>,
  id: string,
  preparationsOnly = true,
) {
  const { rows } = await db.query<Reference>(
    `
    WITH receipts AS (
      SELECT lower(detail->>'name') AS name,lower(detail->>'supplier') AS supplier,
        detail->>'unit' AS unit,(detail->>'size')::bigint AS size,
        coalesce((detail->>'purchased')::date,(e.created_at AT TIME ZONE 'America/Guayaquil')::date) AS day,
        e.created_at,e.version,
        round((detail->>'cents')::numeric / nullif((detail->>'packs')::numeric,0)) AS price
      FROM business_stock_events e JOIN businesses b ON b.id=e.business_id
      WHERE e.business_id=$1 AND e.kind='purchase' AND b.activity='preparations'
    ), latest AS (
      SELECT DISTINCT ON (name,supplier,unit,size) *
      FROM receipts WHERE price BETWEEN 1 AND 10000000
      ORDER BY name,supplier,unit,size,day DESC,created_at DESC,version DESC
    ), offers AS (
      SELECT o.*, row_number() OVER (
        PARTITION BY lower(o.name),lower(o.supplier),o.unit,o.size
        ORDER BY o.created_at DESC,o.id DESC
      ) AS position
      FROM business_offers o JOIN businesses b ON b.id=o.business_id
      WHERE o.business_id=$1 AND (NOT $2::boolean OR b.activity='preparations')
    )
    SELECT o.id,o.name,o.icon,o.supplier,o.unit,o.size,o.minimum::float8,o.created_at,
      coalesce(p.price,o.cents)::float8 AS cents,
      CASE WHEN p.price<>o.cents THEN o.cents END AS "recordedCents",to_char(p.day,'YYYY-MM-DD') AS "purchaseDay"
    FROM offers o LEFT JOIN latest p ON o.position=1
      AND p.name=lower(o.name) AND p.supplier=lower(o.supplier) AND p.unit=o.unit AND p.size=o.size
      AND (p.day,p.created_at)>=((o.created_at AT TIME ZONE 'America/Guayaquil')::date,o.created_at)
    ORDER BY o.created_at DESC,o.id DESC
  `,
    [id, preparationsOnly],
  );
  return rows;
}

export async function currentRecipes(
  db: Pick<Pool, 'query'>,
  id: string,
  recipes: StoredRecipe[],
) {
  const offers = await pricingOffers(db, id);
  return offers.length ? replacementRecipes(recipes, offers) : recipes;
}
