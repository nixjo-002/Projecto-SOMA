import { NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database.service';
// Serializa las reservas incluso si el primer pedido aún no tiene fila que bloquear.
export async function lockBusiness<T>(
  db: DatabaseService,
  owner: string,
  work: (client: PoolClient, id: string) => Promise<T>,
) {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const {
      rows: [shop],
    } = await client.query<{ id: string }>(
      'SELECT id FROM businesses WHERE owner_id=$1 FOR UPDATE',
      [owner],
    );
    if (!shop) throw new NotFoundException('Negocio no disponible.');
    const result = await work(client, shop.id);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
