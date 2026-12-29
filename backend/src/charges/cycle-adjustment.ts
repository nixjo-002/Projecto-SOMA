import { ecuadorYMD, ecuadorPeriodKey } from '../notifications/fine-utils';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  Matches,
} from 'class-validator';
import type { DatabaseService } from '../database.service';
import { fullNameSql } from '../common/member-name';

export class CycleAdjustmentDto {
  @IsIn(['delete', 'reschedule'])
  action: 'delete' | 'reschedule';

  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { each: true })
  periods: string[];

  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsIn(['fee', 'adminFee', 'agasajo'], { each: true })
  types: string[];

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day?: string;

  @IsOptional()
  @Matches(/^[a-f0-9]{64}$/)
  revision?: string;
}

type Candidate = {
  id: string;
  user_id: string;
  name: string;
  period: string;
  type: string;
  amount: string;
  due_date: Date;
  status: string;
  part: number;
  protected: boolean;
};

export async function adjustCycle(
  db: DatabaseService,
  groupId: string,
  input: CycleAdjustmentDto,
  confirm: boolean,
) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const group = (
      await client.query<{ cycle_year: number }>(
        'SELECT cycle_year FROM savings_groups WHERE id=$1 FOR UPDATE',
        [groupId],
      )
    ).rows[0];
    if (
      !group ||
      input.periods.some((p) => !p.startsWith(group.cycle_year + '-'))
    )
      throw new BadRequestException('Elige meses del ciclo del grupo.');
    const deleting = input.action === 'delete';
    const day = input.day;
    if (
      !deleting &&
      (input.periods.length !== 1 ||
        !day ||
        !day.startsWith(group.cycle_year + '-') ||
        !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0, 10) !== day)
    )
      throw new BadRequestException(
        'Elige un período y una fecha válida del ciclo.',
      );
    const closure = await client.query<{ status: string }>(
      'SELECT status FROM annual_closeouts WHERE group_id=$1 AND year=$2 FOR UPDATE',
      [groupId, group.cycle_year],
    );
    if (closure.rows[0] && closure.rows[0].status !== 'draft')
      throw new ConflictException('El ciclo está cerrado.');
    const types = input.types.includes('adminFee')
      ? [...input.types, 'admin_fee']
      : input.types;
    // Obtener un nuevo snapshot de los pagos después de esperar a los cobros concurrentes.
    const locked = await client.query<{ id: string }>(
      `SELECT id FROM charges WHERE group_id=$1 AND period=ANY($2::text[])
      AND type=ANY($3::text[]) AND type IN ('fee','adminFee','admin_fee','agasajo') ORDER BY id FOR UPDATE`,
      [groupId, input.periods, types],
    );
    const candidates = await client.query<Candidate>(
      `SELECT c.id,c.user_id,${fullNameSql('u')} AS name,c.period,c.type,c.amount,c.status,c.part,
      c.due_date,
      (c.status<>'pending' OR c.part<>0 OR COALESCE(c.paid_amount,0)<>0 OR COALESCE(c.fine_amount,0)<>0
      OR EXISTS (SELECT 1 FROM voucher_allocations WHERE charge_id=c.id)
      OR EXISTS (SELECT 1 FROM internal_transfers WHERE from_charge_id=c.id OR to_charge_id=c.id)
      OR EXISTS (SELECT 1 FROM admin_fee_payout_items WHERE charge_id=c.id)) AS protected
      FROM charges c JOIN users u ON u.id=c.user_id WHERE c.id=ANY($1::uuid[]) ORDER BY c.id`,
      [locked.rows.map((r) => r.id)],
    );
    const rows = candidates.rows.map((row) => ({
      ...row,
      day:
        ecuadorPeriodKey(row.due_date) +
        '-' +
        String(ecuadorYMD(row.due_date).day).padStart(2, '0'),
    }));
    const affected = rows.filter(
      (row) => !row.protected && (deleting || row.day !== day),
    );
    const revision = createHash('sha256')
      .update(
        JSON.stringify([
          groupId,
          input.action,
          input.periods,
          input.types,
          day,
          rows,
        ]),
      )
      .digest('hex');
    if (confirm) {
      if (!affected.length || revision !== input.revision)
        throw new ConflictException(
          'Los cargos cambiaron. Vuelve a revisar antes de confirmar.',
        );
      const ids = affected.map((row) => row.id);
      const result = deleting
        ? await client.query('DELETE FROM charges WHERE id=ANY($1::uuid[])', [
            ids,
          ])
        : await client.query(
            'UPDATE charges SET due_date=$2, updated_at=NOW() WHERE id=ANY($1::uuid[])',
            [ids, new Date(day + 'T23:59:59.999-05:00')],
          );
      if (result.rowCount !== ids.length)
        throw new ConflictException(
          'No se pudieron aplicar todos los cambios.',
        );
    }
    await client.query('COMMIT');
    return {
      revision,
      changed: affected.length,
      protected: rows.filter((r) => r.protected).length,
      unchanged: rows.filter((r) => !r.protected).length - affected.length,
      items: affected.map(({ name, period, type, day, amount }) => ({
        name,
        period,
        type,
        day,
        amount: Number(amount),
      })),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
