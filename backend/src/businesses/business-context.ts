import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';

export type BusinessContext = {
  id: string;
  name: string;
  activity: 'preparations' | null;
  userId: string;
  manualProducts?: boolean;
  role: 'owner';
};

// $1 siempre es el sujeto autenticado. La pertenencia no sustituye al control de plan.
const contextSql = `SELECT b.id,b.name,b.activity,b.manual_products AS "manualProducts",m.user_id AS "userId",m.role
 FROM business_memberships m JOIN businesses b ON b.id=m.business_id
 WHERE m.user_id=$1 AND m.role='owner' AND b.owner_id=m.user_id`;

// Subconsulta escalar para que las escrituras y resúmenes nunca elijan la primera tienda.
export const currentBusinessId = `(SELECT id FROM (${contextSql}) AS current_business)`;

async function resolve(
  db: Pool | PoolClient,
  userId: string,
  lock: boolean,
): Promise<BusinessContext | null> {
  const { rows } = await db.query<BusinessContext>(
    contextSql + (lock ? ' FOR UPDATE OF b, m' : ''),
    [userId],
  );
  if (rows.length > 1)
    throw new ConflictException('Selecciona un negocio para continuar.');
  return rows[0] ?? null;
}

export function businessContext(pool: Pool, userId: string) {
  return resolve(pool, userId, false);
}
export async function lockBusinessContext(client: PoolClient, userId: string) {
  const shop = await resolve(client, userId, true);
  if (!shop) throw new NotFoundException('Negocio no disponible.');
  return shop;
}
