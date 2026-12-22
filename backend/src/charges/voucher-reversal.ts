import { ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { fromCents, toCents } from '../common/money';

export type ReversalScope = { groupId: string; userId: string };
type Allocation = {
  id: string; user_id: string; charge_id: string; type: string; part: number; period: string;
  amount: string; fine: string; base: string; paid: string; paid_fine: string; status: string;
};

// La vista previa y la confirmación leen los mismos datos bajo bloqueo, en transacciones separadas.
export async function inspectReversal(client: PoolClient, id: string, scope: ReversalScope) {
  const { groupId, userId } = scope;
  const { rows: [voucher] } = await client.query<{ amount: string; date: Date }>(
    'SELECT amount, date FROM vouchers WHERE id=$1 AND group_id=$2 FOR UPDATE', [id, groupId],
  );
  if (!voucher) throw new NotFoundException('El pago ya no está disponible.');
  const { rows } = await client.query<Allocation>(
    `SELECT a.id, a.charge_id, a.amount, COALESCE(a.fine_amount,0) AS fine,
            c.user_id, c.type, c.part, c.period, c.amount AS base, c.status,
            COALESCE(c.paid_amount,0) AS paid, COALESCE(c.fine_amount,0) AS paid_fine
     FROM voucher_allocations a JOIN charges c ON c.id=a.charge_id
     WHERE a.voucher_id=$1 AND c.group_id=$2
     ORDER BY c.id, a.id FOR UPDATE OF c,a`, [id, groupId],
  );
  if (!rows.some(r => r.user_id === userId)) throw new NotFoundException('Este pago no corresponde al socio.');
  const { rows: [checks] } = await client.query<{ fund: boolean; special: boolean; count: number }>(
    `SELECT EXISTS (SELECT 1 FROM annual_closeout_payouts WHERE voucher_id=$1 AND reversed_at IS NULL) AS fund,
            EXISTS (SELECT 1 FROM charges WHERE source_charge_id=ANY($2::uuid[]) AND type='fine') AS special,
            (SELECT count(*)::int FROM voucher_allocations WHERE voucher_id=$1) AS count`,
    [id, rows.map(r => r.charge_id)],
  );
  if (checks.fund) throw new ConflictException('Revierte el descuento desde el cierre del ciclo.');
  if (checks.special || rows.some(r => r.type === 'extra_savings')) {
    throw new ConflictException('Este pago incluye ahorro extra o multas vinculadas. Revísalo en el panel web.');
  }
  if (checks.count !== rows.length || new Set(rows.map(r => r.charge_id)).size !== rows.length ||
      rows.reduce((n, r) => n + toCents(r.amount), 0) !== toCents(voucher.amount)) {
    throw new ConflictException('El reparto requiere revisión antes de anular el pago.');
  }
  const lines = rows.map(r => {
    const amount = toCents(r.amount);
    const fine = toCents(r.fine);
    const base = toCents(r.base);
    const paid = toCents(r.paid) - toCents(r.paid_fine);
    if (!['paid', 'partial'].includes(r.status) || amount <= 0 || fine < 0 || fine > amount ||
        fine > toCents(r.paid_fine) || paid < amount - fine || paid > base) {
      throw new ConflictException('El saldo requiere revisión antes de anular el pago.');
    }
    return {
      id: r.id, userId: r.user_id, type: r.type, part: r.part, period: r.period,
      amount: fromCents(amount), fine: fromCents(fine), before: fromCents(base - paid),
      after: fromCents(base - paid + amount - fine),
    };
  });
  const revision = createHash('sha256').update(JSON.stringify([id, groupId, userId, voucher, rows])).digest('hex');
  return { revision, total: fromCents(toCents(voucher.amount)), lines };
}
