import { toCents } from '../common/money';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { fullNameSql } from '../common/member-name';
import type { DatabaseService } from '../database.service';

export interface OwnerInput {
  memberId?: string;
  externalId?: string;
  externalName?: string;
}

export async function withOwner<T>(
  db: DatabaseService,
  groupId: string,
  input: OwnerInput,
  save: (client: PoolClient, ownerId: string | null) => Promise<T>,
) {
  const { memberId, externalId } = input;
  const name = input.externalName?.trim().replace(/\s+/g, ' ');
  const count = [memberId, externalId, name].filter(Boolean).length;
  if (count > 1) throw new BadRequestException('Elige un solo responsable.');
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    let id: string | null = null;
    if (count) {
      const result = await client.query<{ id: string }>(
        memberId
          ? `INSERT INTO liquidity_owners (group_id,user_id,name)
             SELECT gm.group_id, u.id, ${fullNameSql('u')} FROM group_members gm
             JOIN users u ON u.id=gm.user_id WHERE gm.group_id=$1 AND gm.user_id=$2
             ON CONFLICT (group_id,user_id) DO UPDATE SET name=excluded.name RETURNING id`
          : externalId
            ? 'SELECT id FROM liquidity_owners WHERE group_id=$1 AND id=$2 AND user_id IS NULL'
            : `INSERT INTO liquidity_owners (group_id,name) VALUES ($1,$2)
               ON CONFLICT (group_id,lower(name)) WHERE user_id IS NULL DO NOTHING RETURNING id`,
        [groupId, memberId || externalId || name],
      );
      if (!result.rows.length)
        throw new BadRequestException(
          name
            ? 'Ese nombre ya existe. Elige a la persona guardada o usa un nombre distinto.'
            : 'El responsable no pertenece a este grupo.',
        );
      id = result.rows[0].id;
    }
    const result = await save(client, id);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function assertSameOwner(
  rows: { owner_id: string | null; description: string }[],
  expectedOwnerId?: string | null,
) {
  if (
    expectedOwnerId !== undefined &&
    rows.some((row) => row.owner_id !== expectedOwnerId)
  )
    throw new ConflictException(
      'Cambió el responsable. Actualiza la lista antes de registrar la devolución.',
    );
  const keys = new Set(
    rows.map(
      (row) => row.owner_id || 'legacy:' + row.description.trim().toUpperCase(),
    ),
  );
  if (keys.size > 1)
    throw new BadRequestException(
      'Las salidas no corresponden al mismo responsable.',
    );
}

export interface OwnerSelection {
  id: string;
  ownerId: string | null;
  paidCents: number;
}

export async function changeOwners(
  client: PoolClient,
  groupId: string,
  ownerId: string | null,
  items: OwnerSelection[],
) {
  if (!ownerId) throw new BadRequestException('Elige un responsable.');
  const expected = new Map(items.map((item) => [item.id, item]));
  if (!items.length || expected.size !== items.length)
    throw new BadRequestException('Selecciona salidas sin repetir.');
  const ids = [...expected.keys()];
  // Mismo orden de bloqueo que las devoluciones en efectivo y con ahorro.
  const { rows } = await client.query<{
    id: string;
    owner_id: string | null;
    paid_amount: string;
  }>(
    `SELECT id, owner_id, paid_amount FROM liquidity_movements
     WHERE group_id=$1 AND type='out' AND id=ANY($2::uuid[])
     ORDER BY date, created_at, id FOR UPDATE`,
    [groupId, ids],
  );
  if (
    rows.length !== ids.length ||
    rows.some((row) => {
      const item = expected.get(row.id);
      return (
        !item ||
        item.ownerId !== row.owner_id ||
        item.paidCents !== toCents(row.paid_amount)
      );
    })
  )
    throw new ConflictException(
      'Cambió una salida. Actualiza la lista y vuelve a seleccionar.',
    );
  const result = await client.query(
    `UPDATE liquidity_movements SET owner_id=$3
     WHERE group_id=$1 AND id=ANY($2::uuid[]) AND owner_id IS DISTINCT FROM $3`,
    [groupId, ids, ownerId],
  );
  return { changed: result.rowCount };
}
