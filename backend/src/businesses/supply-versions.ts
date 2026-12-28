import type { Pool, PoolClient } from 'pg';

export type Versions = Record<string, string>;

// Solo para preparaciones. La oferta del lote es el destino autorizado de una
// sustitución. La oferta de compra se conserva como comprobante de procedencia.
export async function supplyVersions(
  db: Pick<Pool, 'query'>,
  business: string,
): Promise<Versions> {
  const { rows } = await db.query<{ id: string; current: string }>(
    `
    SELECT id, current FROM (
      SELECT o.id, first_value(o.id) OVER (
        PARTITION BY lower(o.name),lower(o.supplier),o.unit,o.size
        ORDER BY o.created_at DESC,o.id DESC
      ) AS current
      FROM business_offers o JOIN businesses b ON b.id=o.business_id
      WHERE o.business_id=$1 AND b.activity='preparations'
    ) versions WHERE id<>current
  `,
    [business],
  );
  return Object.fromEntries(rows.map(({ id, current }) => [id, current]));
}

export async function pendingPackages(c: PoolClient, business: string) {
  const { rows } = await c.query<{ offer: string }>(
    'SELECT offer FROM business_supply_orders WHERE business_id=$1 AND NOT cancelled AND received<packs',
    [business],
  );
  if (!rows.length) return () => false;
  const versions = await supplyVersions(c, business);
  const pending = new Set(rows.map(({ offer }) => versions[offer] ?? offer));
  return (offer: string) => pending.has(versions[offer] ?? offer);
}
