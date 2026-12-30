// Solo se incluye en mine/panel. Un teléfono compartido no acredita la autoría
// de un comprobante. Los envíos móviles vinculan cuenta y grupo en message_id.
export const memberActivitySql = `
WITH events AS (
  SELECT group_id::text AS club, id::text AS id, 'loan_' || status AS kind,
         coalesce(resolved_at,created_at) AS happened
    FROM loan_requests
   WHERE user_id=$1 AND status IN ('pending','approved','rejected','cancelled')
  UNION ALL
  SELECT v.group_id::text, v.id::text, 'payment_registered',
         v.created_at AT TIME ZONE 'UTC'
    FROM vouchers v
   WHERE EXISTS (
     SELECT 1 FROM voucher_allocations a JOIN charges c ON c.id=a.charge_id
      WHERE a.voucher_id=v.id AND c.user_id=$1 AND c.group_id=v.group_id AND a.amount>0
   ) AND NOT EXISTS (
     SELECT 1 FROM whatsapp_receipt_intakes i
      WHERE i.voucher_id=v.id AND NOT i.false_positive
        AND i.message_id LIKE 'mobile:' || $1::uuid::text || ':' || v.group_id::text || ':%'
   )
  UNION ALL
  SELECT split_part(message_id,':',3), id::text,
         CASE WHEN voucher_id IS NOT NULL THEN 'receipt_registered'
              WHEN dismissed_at IS NOT NULL THEN 'receipt_dismissed'
              WHEN processed_at IS NOT NULL OR (processing_attempts>=5 AND processing_error IS NOT NULL
                    AND processing_lease_until IS NULL) THEN 'receipt_review'
              ELSE 'receipt_processing' END,
         coalesce(dismissed_at,processed_at,received_at) AT TIME ZONE 'UTC'
    FROM whatsapp_receipt_intakes
   WHERE NOT false_positive AND message_id LIKE 'mobile:' || $1::uuid::text || ':%'
), ranked AS (
  SELECT *,row_number() OVER (PARTITION BY club ORDER BY happened DESC,id DESC) AS pos
    FROM events
), activity AS (
  SELECT club,json_agg(json_build_object('id',id,'kind',kind,'at',happened)
    ORDER BY pos) AS entries
    FROM ranked WHERE pos<=6 GROUP BY club
)`;
