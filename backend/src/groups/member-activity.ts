// Solo se incluye en mine/panel. Un teléfono compartido no acredita la autoría
// de un comprobante. Los envíos móviles vinculan cuenta y grupo en message_id.
export const memberActivitySql = `
WITH events AS (
  SELECT group_id::text AS club, id::text AS id, 'loan_' || status AS kind,
         coalesce(resolved_at,created_at) AS happened
    FROM loan_requests
   WHERE user_id=$1 AND status IN ('pending','approved','rejected','cancelled')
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
