import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsNumber, IsOptional, IsUUID, Min, ValidateNested } from 'class-validator';
import { DatabaseService } from '../database.service';
import { toCents } from '../common/money';
import { ownsSomaFund, personalFunds } from './fund-custody';

class FundPart {
  @IsUUID() groupId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
}

export class FundIncomeDto {
  @IsOptional() @IsUUID() groupId?: string;
  @IsOptional() @IsArray() @ArrayNotEmpty() @ValidateNested({ each: true }) @Type(() => FundPart)
  parts?: FundPart[];
  @IsUUID() requestId!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
}

// El mismo ingreso representa la salida del fondo. Su anulación revierte ambos efectos.
export async function recordFundIncome(db: DatabaseService, userId: string, dto: FundIncomeDto, actor: string) {
  if (actor !== userId || !ownsSomaFund(userId)) throw new ForbiddenException('Solo el titular puede mover estos fondos.');
  // Se admite también el formato de un solo grupo de la primera APK.
  const parts = dto.parts ?? (dto.groupId ? [{ groupId: dto.groupId, amount: dto.amount }] : []);
  const cents = parts.reduce((sum, part) => sum + toCents(part.amount), 0);
  if (!parts.length || (dto.parts && dto.groupId) ||
      parts.some(p => !p.groupId || p.amount <= 0 || toCents(p.amount) / 100 !== p.amount) ||
      new Set(parts.map(p => p.groupId.toLowerCase())).size !== parts.length ||
      !Number.isSafeInteger(cents) || cents / 100 !== dto.amount)
    throw new BadRequestException('Revisa los grupos y el total del retiro.');
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const profile = await client.query('SELECT 1 FROM personal_profiles WHERE user_id = $1 AND is_active FOR UPDATE', [userId]);
    if (!profile.rowCount) throw new ForbiddenException('El perfil no está activo.');
    const { rows: [previous] } = await client.query<{ id: string; amount: string; voided_at: Date | null }>(
      'SELECT id, amount, voided_at FROM personal_transactions WHERE user_id = $1 AND request_id = $2',
      [userId, dto.requestId]);
    if (previous) {
      const saved = await client.query<{ group_id: string; amount: string }>(
        'SELECT group_id, amount FROM personal_fund_parts WHERE transaction_id = $1', [previous.id]);
      const amounts = new Map(saved.rows.map(r => [r.group_id, toCents(r.amount)]));
      if (previous.voided_at || toCents(previous.amount) !== cents || amounts.size !== parts.length ||
          parts.some(p => amounts.get(p.groupId.toLowerCase()) !== toCents(p.amount)))
        throw new ConflictException('La solicitud ya se usó. Actualiza los movimientos.');
      await client.query('COMMIT');
      return { id: previous.id };
    }
    const linked = await client.query<{ id: string; name: string }>(`
      SELECT g.id, g.name FROM personal_group_links l JOIN savings_groups g ON g.id = l.group_id
      JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = l.user_id AND gm.is_group_admin
      WHERE l.user_id = $1 ORDER BY g.id FOR SHARE OF l, gm, g`, [userId]);
    const { funds, total } = await personalFunds(client, userId, linked.rows);
    const lines = parts.map(part => {
      const source = funds.find(f => f.id === part.groupId.toLowerCase());
      if (!source || toCents(part.amount) > toCents(source.amount) || cents > toCents(total))
        throw new BadRequestException('Saldo insuficiente en Fondos de SOMA. Actualiza y revisa el monto.');
      return { ...part, name: source.name };
    });
    const notes = lines.length === 1 ? lines[0].name :
      lines.map(line => line.name + ' · $' + line.amount.toFixed(2)).join('\n');
    const { rows: [income] } = await client.query<{ id: string }>(`
      INSERT INTO personal_transactions
        (user_id, kind, account, amount, occurred_on, description, notes, created_by, soma_fund_group_id, request_id)
      VALUES ($1::uuid, 'income', 'bank', $2, (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date,
        'Ingreso desde Fondos de SOMA', $3, $1::uuid::text, $4, $5) RETURNING id`,
      [userId, cents / 100, notes, lines.length === 1 ? lines[0].groupId : null, dto.requestId]);
    await client.query(`
      INSERT INTO personal_fund_parts (transaction_id, group_id, amount)
      SELECT $1, * FROM unnest($2::uuid[], $3::numeric[])`,
      [income.id, lines.map(line => line.groupId), lines.map(line => line.amount)]);
    await client.query('COMMIT');
    return income;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
