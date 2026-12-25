// No exponer textos libres de revisión, errores internos, identificadores de otros
// comprobantes ni asignaciones de familiares, incluso si comparten teléfono.
export function dismissalCode(by: string | null, reason: string | null) {
  if (by !== 'auto') return 'manual';
  if (
    reason?.startsWith('No es un comprobante: captura de una pantalla de SOMA')
  )
    return 'soma_screen';
  if (reason?.startsWith('Reemplazado por el reenvío ')) return 'replaced';
  if (
    reason?.startsWith('Reenvío duplicado del comprobante ') ||
    reason?.startsWith('Comprobante duplicado:')
  )
    return 'duplicate';
  return 'other';
}

export const memberReceiptQuery = `
WITH mine AS (
  SELECT id, received_at, voucher_id, dismissed_at, dismissed_by, dismissed_reason,
         processed_at, processing_error IS NOT NULL AND processing_attempts >= 5
         AND processing_lease_until IS NULL AS stalled
  FROM whatsapp_receipt_intakes
  WHERE NOT false_positive AND message_id LIKE $1
    AND ($4::uuid IS NULL OR id = $4::uuid)
    AND EXISTS (SELECT 1 FROM group_members WHERE user_id=$2 AND group_id=$3)
  ORDER BY received_at DESC, id DESC LIMIT 30
)
SELECT i.id, i.received_at, i.dismissed_by, i.dismissed_reason,
  CASE WHEN i.voucher_id IS NOT NULL THEN 'applied'
       WHEN i.dismissed_at IS NOT NULL THEN 'dismissed'
       WHEN i.processed_at IS NULL AND NOT i.stalled THEN 'processing'
       ELSE 'review' END AS status,
  CASE WHEN d.parsed_amount > 0 THEN d.parsed_amount::float8 END AS detected,
  CASE WHEN i.voucher_id IS NOT NULL THEN COALESCE(a.personal,0) END AS personal,
  CASE WHEN v.amount=d.parsed_amount AND d.matched_user_id=$2 AND d.matched_group_id=$3
       THEN (v.amount - (SELECT coalesce(sum(amount),0) FROM voucher_allocations
                         WHERE voucher_id=v.id))::float8 END AS unassigned,
  a.items, i.stalled
FROM mine i
LEFT JOIN vouchers v ON v.id=i.voucher_id AND v.group_id=$3
LEFT JOIN LATERAL (
 SELECT parsed_amount,matched_user_id,matched_group_id FROM shadow_voucher_decisions
 WHERE intake_id=i.id ORDER BY decided_at DESC LIMIT 1
) d ON true
LEFT JOIN LATERAL (
 SELECT sum(total)::float8 personal, jsonb_agg(jsonb_build_object(
   'concept',kind,'amount',total,'fine',fine) ORDER BY kind) items
 FROM (
   SELECT c.type kind, sum(va.amount) total, sum(coalesce(va.fine_amount,0)) fine
   FROM voucher_allocations va JOIN charges c ON c.id=va.charge_id
   WHERE va.voucher_id=i.voucher_id AND c.user_id=$2 AND c.group_id=$3
   GROUP BY c.type
 ) own
) a ON i.voucher_id IS NOT NULL
ORDER BY i.received_at DESC, i.id DESC`;

type HistoryRow = {
  id: string;
  received_at: Date;
  status: 'processing' | 'applied' | 'review' | 'dismissed';
  dismissed_by: string | null;
  dismissed_reason: string | null;
  detected: number | null;
  personal: number | null;
  unassigned: number | null;
  items: { concept: string; amount: number; fine: number }[] | null;
  stalled: boolean;
};

export function memberReceipt(row: HistoryRow) {
  return {
    id: row.id,
    received_at: row.received_at,
    status: row.status,
    detected: row.detected,
    reason:
      row.status === 'dismissed'
        ? dismissalCode(row.dismissed_by, row.dismissed_reason)
        : row.status === 'review' && row.stalled
          ? 'unreadable'
          : null,
    unassigned:
      row.status === 'applied' && row.unassigned != null && row.unassigned > 0
        ? row.unassigned
        : null,
    personal: row.status === 'applied' ? row.personal : null,
    items: row.status === 'applied' ? (row.items ?? []) : [],
  };
}
