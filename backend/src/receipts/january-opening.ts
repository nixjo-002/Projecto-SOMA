import { getContextText } from './context-text';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database.service';
import type { AllocationResult } from '../charges/allocation.service';
import { toCents } from '../common/money';
import { ecuadorPeriodKey } from '../notifications/fine-utils';
import { openGroupSql } from '../groups/group-closed';

interface OpeningInput {
  intakeId: string;
  userId: string;
  groupId: string;
  receiptDate?: string;
  receivedAt?: Date | string;
  amount: number;
}

interface Charge {
  id: string;
  period: string;
  type: string;
  part: number;
  status: string;
  amount: string;
  paid_amount: string | null;
  fine_amount: string | null;
  voluntary: boolean;
}

export function openingTotal(
  rows: Charge[],
  period: string,
  amount: number,
): AllocationResult | null {
  const seen = new Set<string>();
  for (const row of rows) {
    const key = row.type + '/' + row.part;
    if (
      seen.has(key) ||
      row.period !== period ||
      !['fee', 'adminFee'].includes(row.type) ||
      row.status !== 'pending' ||
      row.voluntary ||
      Number(row.paid_amount) !== 0 ||
      Number(row.fine_amount) !== 0 ||
      !(Number(row.amount) > 0)
    )
      return null;
    seen.add(key);
  }
  if (
    !seen.has('fee/0') ||
    rows.reduce((sum, c) => sum + toCents(Number(c.amount)), 0) !==
      toCents(amount)
  )
    return null;
  return {
    strategy: 'exact_match',
    allocations: rows.map((c) => ({
      chargeId: c.id,
      amount: Number(c.amount),
      fine: 0,
    })),
    fullyCoveredChargeIds: rows.map((c) => c.id),
    partiallyCoveredChargeId: null,
    leftoverAmount: 0,
  };
}

// Solo una instrucción en el propio comprobante o una autorización fechada del grupo.
// La fecha de pago nunca se sustituye por el 1 de enero.
export function openingInstruction(
  caption: string | null,
  year: number,
  authorized: boolean,
) {
  const text = (caption || '')
    .replace(/#grupo:[a-z0-9-]+/gi, '')
    .trim()
    .toLowerCase()
    .replace(/[.!,]+$/, '')
    .replace(/\s+/g, ' ');
  if (!text) return authorized;
  return new RegExp(
    '^(?:pago (?:de )?)?(?:mi )?(?:cuota (?:de )?|apertura (?:de )?)?enero (?:de )?' +
      year +
      '$',
  ).test(text);
}

export async function januaryOpening(
  db: DatabaseService | PoolClient,
  input: OpeningInput,
  previous: AllocationResult,
  mode: 'propose' | 'preview' | 'locked',
): Promise<AllocationResult> {
  if (mode === 'locked')
    previous = {
      strategy: 'none',
      allocations: [],
      fullyCoveredChargeIds: [],
      partiallyCoveredChargeId: null,
      leftoverAmount: input.amount,
    };
  if (!input.receivedAt || !input.receiptDate || !input.amount) return previous;
  const month = ecuadorPeriodKey(new Date(input.receivedAt));
  if (!month.endsWith('-12') || !input.receiptDate.startsWith(month + '-'))
    return previous;
  if (
    mode !== 'locked' &&
    (previous.strategy !== 'none' ||
      previous.allocations.length ||
      previous.ambiguousExactMatch)
  )
    return previous;
  const year = Number(month.slice(0, 4)) + 1;
  const period = year + '-01';
  const lock = mode === 'locked';
  const context = await db.query(
    `SELECT i.caption, i.received_at::text AS received_at, g.cycle_year, i.phone, i.message_id
       FROM whatsapp_receipt_intakes i
       JOIN shadow_voucher_decisions d ON d.intake_id=i.id
       JOIN savings_groups g ON g.id=d.matched_group_id
       JOIN group_members m ON m.group_id=g.id AND m.user_id=d.matched_user_id
       JOIN users u ON u.id=m.user_id
      WHERE i.id=$1 AND g.id=$2 AND m.user_id=$3 AND g.cycle_year=$4
        AND i.voucher_id IS NULL AND i.dismissed_at IS NULL AND NOT i.false_positive
        AND (i.message_id LIKE 'mobile:' || m.user_id::text || ':' || g.id::text || ':%'
          OR (u.telefono <> '' AND regexp_replace(i.phone,'^593','0')=u.telefono))
        AND d.phone_match_count=1 AND m.status='active' AND m.family_head_id IS NULL
        AND (i.chosen_group_id IS NULL OR i.chosen_group_id=g.id)
        AND (i.group_choice_source IS NULL OR i.group_choice_source IN ('open','answer','whatsapp_group','text','pending'))
        AND ${openGroupSql('g')}
        AND NOT EXISTS (SELECT 1 FROM group_members other JOIN users o ON o.id=other.user_id
          WHERE other.group_id=g.id AND other.user_id<>m.user_id
          AND (other.family_head_id=m.user_id OR o.telefono=u.telefono))
        ${lock ? 'FOR UPDATE OF i, m, d, u' : ''}`,
    [input.intakeId, input.groupId, input.userId, year],
  );
  const row = context.rows[0] as
    | {
        phone: string;
        received_at: string;
        cycle_year: number;
        message_id: string | null;
        caption: string | null;
      }
    | undefined;
  if (!row || Number(row.cycle_year) !== year) return previous;
  // El grupo elegido debe seguir siendo el único con la obligación más próxima.
  // Repetir la consulta bajo bloqueo protege también el reintento de una decisión vieja.
  const competing = await db.query(
    `SELECT c.id FROM charges c
       JOIN savings_groups other ON other.id=c.group_id
       JOIN group_members gm ON gm.group_id=c.group_id AND gm.user_id=c.user_id
       JOIN users payer ON payer.id=gm.user_id
      WHERE c.group_id<>$1 AND (gm.user_id=$2 OR payer.telefono=regexp_replace($3::text,'^593','0'))
        AND ${openGroupSql('other')}
        AND c.status IN ('pending','partial')
        AND (c.due_date < $4::timestamp OR (c.type='fee' AND c.part>0 AND c.period<=$5))
        AND c.amount>coalesce(c.paid_amount,0)-coalesce(c.fine_amount,0)
      ORDER BY c.id LIMIT 1 ${lock ? 'FOR UPDATE OF c, gm' : ''}`,
    [input.groupId, input.userId, row.phone, year + '-02-01 05:00:00', period],
  );
  if (competing.rows.length) return previous;
  const charges = await db.query(
    `SELECT id, period, type, part, status, amount, paid_amount, fine_amount, voluntary
       FROM charges WHERE group_id=$1 AND user_id=$2
        AND (period=$3 OR (status IN ('pending','partial') AND (period<$3 OR due_date<$4::timestamptz AT TIME ZONE 'UTC')))
       ORDER BY id ${lock ? 'FOR UPDATE' : ''}`,
    [input.groupId, input.userId, period, year + '-01-01T00:00:00-05:00'],
  );
  const proposal = openingTotal(charges.rows as Charge[], period, input.amount);
  if (!proposal) return previous;
  const approval = await db.query(
    `SELECT 1 FROM system_config WHERE key=$1 AND value->>'period'=$3 AND value->>'scope'='exact-opening'
       AND updated_at <= $2::timestamp ${lock ? 'FOR SHARE' : ''}`,
    ['jan:' + year + ':' + input.groupId, row.received_at, period],
  );
  const caption = row.message_id?.startsWith('mobile:')
    ? row.caption
    : await getContextText(db, row.phone, row.received_at, row.caption);
  if (!openingInstruction(caption, year, approval.rows.length === 1)) {
    return mode === 'preview'
      ? proposal
      : { ...previous, januaryOpening: 'review' };
  }
  return { ...proposal, januaryOpening: 'authorized' };
}
