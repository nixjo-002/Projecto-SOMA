// Solo se incluye en mine/panel. Un teléfono compartido no acredita la autoría
// de un comprobante. Los envíos móviles vinculan cuenta y grupo en message_id.
export const memberActivitySql = `
WITH events AS (
  SELECT group_id::text AS club, id::text AS id, 'loan_' || status AS kind,
         coalesce(resolved_at,created_at) AS happened, NULL::uuid AS voucher,
         CASE WHEN status='approved' THEN approved_amount ELSE amount END AS amount,
         CASE WHEN status='approved' THEN approved_term_months ELSE term_months END AS months,
         CASE WHEN status='approved' THEN loan_id END AS loan
    FROM loan_requests
   WHERE user_id=$1 AND status IN ('pending','approved','rejected','cancelled')
  UNION ALL
  SELECT v.group_id::text, v.id::text, 'payment_registered',
         v.created_at AT TIME ZONE 'UTC',v.id,NULL,NULL,NULL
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
         coalesce(dismissed_at,processed_at,received_at) AT TIME ZONE 'UTC',voucher_id,NULL,NULL,NULL
    FROM whatsapp_receipt_intakes
   WHERE NOT false_positive AND message_id LIKE 'mobile:' || $1::uuid::text || ':%'
), ranked AS (
  SELECT *,row_number() OVER (PARTITION BY club ORDER BY happened DESC,id DESC) AS pos
    FROM events
), activity AS (
  SELECT club,json_agg(json_strip_nulls(json_build_object(
    'id',id,'kind',kind,'at',happened,'amount',amount,'months',months,
    'firstDue', (SELECT to_char(min(c.due_date),'YYYY-MM-DD') FROM charges c
      WHERE c.loan_id=ranked.loan AND c.user_id=$1 AND c.group_id::text=ranked.club
        AND c.type IN ('loan_capital','loan_interest','loan_payment')),
    'periods', (SELECT json_agg(DISTINCT c.period ORDER BY c.period)
      FROM voucher_allocations a JOIN charges c ON c.id=a.charge_id
      WHERE a.voucher_id=ranked.voucher AND c.user_id=$1 AND c.group_id::text=ranked.club
        AND a.amount>0 AND c.period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    'parts', (SELECT json_agg(json_build_object('type',part,'amount',total) ORDER BY part)
      FROM (
        SELECT x.part, sum(x.value) total FROM voucher_allocations a
        JOIN charges c ON c.id=a.charge_id
        CROSS JOIN LATERAL (VALUES
          (c.type::text,a.amount-coalesce(a.fine_amount,0)),
          ('fine',coalesce(a.fine_amount,0))
        ) x(part,value)
        WHERE a.voucher_id=ranked.voucher AND c.user_id=$1 AND c.group_id::text=ranked.club
        GROUP BY x.part HAVING sum(x.value)>0
      ) own)
  ))
    ORDER BY pos) AS entries
    FROM ranked WHERE pos<=6 GROUP BY club
)`;
