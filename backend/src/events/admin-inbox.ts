import { fullNameSql } from '../common/member-name';

// A single snapshot. Keep the receipt window in sync with manage/receipts.
// The authenticated inbox previews the first task or latest cash movement. Never return proofs or account details.
export const adminInboxSql = `
  WITH recent AS (
    SELECT id,received_at,processed_at,processing_error,voucher_id,dismissed_at,false_positive
    FROM whatsapp_receipt_intakes ORDER BY received_at DESC LIMIT 100
  ), items AS (
    SELECT 'receipts' AS topic,id::text AS ref, NULL::uuid AS club,
      received_at AT TIME ZONE 'UTC' AS stamp, NULL::uuid AS person, NULL::numeric AS amount,
      CASE WHEN processing_error IS NOT NULL THEN 'error' ELSE 'review' END AS operation
    FROM recent WHERE voucher_id IS NULL AND dismissed_at IS NULL AND NOT false_positive
      AND (processed_at IS NOT NULL OR processing_error IS NOT NULL
        OR EXISTS (SELECT 1 FROM shadow_voucher_decisions d WHERE d.intake_id=recent.id))
    UNION ALL
    SELECT 'services',id::text,NULL,submitted,target,cents/100.0,plan FROM soma_renewals WHERE reviewed IS NULL
    UNION ALL
    SELECT 'loans',r.id::text,g.id,r.created_at,r.user_id,r.amount,'request'
    FROM loan_requests r JOIN savings_groups g ON g.id=r.group_id
    WHERE r.status='pending' AND g.modules_config->'loans'->>'enabled'='true'
    UNION ALL
    SELECT 'cash',v.id::text,g.id,v.created_at AT TIME ZONE 'UTC',NULL,v.amount,'payment'
    FROM vouchers v JOIN savings_groups g ON g.id=v.group_id
    WHERE v.created_at >= (now() AT TIME ZONE 'UTC') - interval '24 hours'
      AND extract(year from v.date)=g.cycle_year
    UNION ALL
    SELECT 'cash',m.id::text,g.id,m.created_at AT TIME ZONE 'UTC',m.owner_id,m.amount,m.type::text
    FROM liquidity_movements m JOIN savings_groups g ON g.id=m.group_id
    WHERE m.created_at >= (now() AT TIME ZONE 'UTC') - interval '24 hours'
      AND left(m.period,4)=g.cycle_year::text
  ), ranked AS (
    SELECT *,row_number() OVER (PARTITION BY topic,club ORDER BY
      CASE WHEN topic='cash' THEN stamp END DESC,stamp,ref) AS pos FROM items
  )
  SELECT max(${fullNameSql('u')}) FILTER (WHERE i.pos=1) AS person,
    max(i.amount) FILTER (WHERE i.pos=1)::float8 AS amount,
    max(i.operation) FILTER (WHERE i.pos=1) AS operation,
    max(i.stamp) FILTER (WHERE i.pos=1) AS preview_at,
    i.topic,g.slug,g.name,count(*)::int AS total,(array_agg(i.ref ORDER BY i.stamp,i.ref))[1] AS first,
    (array_agg(i.ref ORDER BY i.stamp DESC,i.ref DESC))[1] AS newest,max(i.stamp) AS latest
  FROM ranked i LEFT JOIN users u ON i.pos=1 AND u.id=i.person LEFT JOIN savings_groups g ON g.id=i.club
  GROUP BY i.topic,g.id ORDER BY max(i.stamp) DESC
`;
