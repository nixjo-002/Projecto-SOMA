// A single snapshot. Keep the receipt window in sync with manage/receipts.
// Return identifiers for deduplication, never proof images, phone numbers or amounts.
export const adminInboxSql = `
  WITH recent AS (
    SELECT id,received_at,processed_at,processing_error,voucher_id,dismissed_at,false_positive
    FROM whatsapp_receipt_intakes ORDER BY received_at DESC LIMIT 100
  ), items AS (
    SELECT 'receipts' AS topic,id::text AS ref, NULL::uuid AS club,
      received_at AT TIME ZONE 'UTC' AS stamp
    FROM recent WHERE voucher_id IS NULL AND dismissed_at IS NULL AND NOT false_positive
      AND (processed_at IS NOT NULL OR processing_error IS NOT NULL
        OR EXISTS (SELECT 1 FROM shadow_voucher_decisions d WHERE d.intake_id=recent.id))
    UNION ALL
    SELECT 'services',id::text,NULL,submitted FROM soma_renewals WHERE reviewed IS NULL
    UNION ALL
    SELECT 'loans',r.id::text,g.id,r.created_at
    FROM loan_requests r JOIN savings_groups g ON g.id=r.group_id
    WHERE r.status='pending' AND g.modules_config->'loans'->>'enabled'='true'
    UNION ALL
    SELECT 'cash',v.id::text,g.id,v.created_at AT TIME ZONE 'UTC'
    FROM vouchers v JOIN savings_groups g ON g.id=v.group_id
    WHERE v.created_at >= (now() AT TIME ZONE 'UTC') - interval '24 hours'
      AND extract(year from v.date)=g.cycle_year
    UNION ALL
    SELECT 'cash',m.id::text,g.id,m.created_at AT TIME ZONE 'UTC'
    FROM liquidity_movements m JOIN savings_groups g ON g.id=m.group_id
    WHERE m.created_at >= (now() AT TIME ZONE 'UTC') - interval '24 hours'
      AND left(m.period,4)=g.cycle_year::text
  )
  SELECT i.topic,g.slug,g.name,count(*)::int AS total,(array_agg(i.ref ORDER BY i.stamp,i.ref))[1] AS first,
    (array_agg(i.ref ORDER BY i.stamp DESC,i.ref DESC))[1] AS newest,max(i.stamp) AS latest
  FROM items i LEFT JOIN savings_groups g ON g.id=i.club
  GROUP BY i.topic,g.id ORDER BY max(i.stamp) DESC
`;
