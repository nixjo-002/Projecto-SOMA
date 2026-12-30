import type { Queryable } from '../capital/group-cash';
import { fullNameSql } from '../common/member-name';

// Un registro por socio afectado. La ficha individual solo recibe sus comprobantes.
export function reversalHistory(
  db: Queryable,
  groupId: string,
  userId: string | null,
) {
  return db.query(
    `SELECT d.voucher_id, d.user_id AS member_id, d.amount, d.reason, d.user_id = $2 AS own,
                ${fullNameSql('u')} AS member_name,
                CASE WHEN d.deleted_by = 'admin' THEN 'Administración SOMA'
                     ELSE ${fullNameSql('actor')} END AS actor_name,
                to_char(d.deleted_at AT TIME ZONE current_setting('TimeZone')
                    AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD HH24:MI') AS local_time
         FROM voucher_deletions d
         LEFT JOIN users u ON u.id = d.user_id
         LEFT JOIN users actor ON actor.id::text = d.deleted_by
         WHERE d.group_id = $1 AND ($2::uuid IS NULL OR EXISTS (
             SELECT 1 FROM voucher_deletions mine
             WHERE mine.group_id = $1 AND mine.user_id = $2 AND mine.voucher_id = d.voucher_id
         ))
         ORDER BY d.deleted_at DESC, d.voucher_id, (d.user_id = $2) DESC NULLS LAST, d.id`,
    [groupId, userId],
  );
}
