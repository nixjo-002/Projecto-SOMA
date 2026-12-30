import type { Pool } from 'pg';

const today = "(now() AT TIME ZONE 'America/Guayaquil')::date";

// All subscription writers lock the owner first. Re-read after acquiring that
// lock so a payment, pause or another worker can supersede this event.
export async function renewCourtesies(pool: Pool) {
  const due = await pool.query<{
    target: string;
    service: string;
    id: string;
  }>(`
    SELECT e.target,e.service,e.id FROM soma_service_events e
    JOIN users u ON u.id=e.target AND u.closed_at IS NULL AND u.is_active
      AND u.account_owner_id IS NULL AND NOT coalesce(u.is_soma,false)
    WHERE e.auto_renew AND e.ends<=${today}
    AND NOT EXISTS(SELECT FROM soma_service_events n WHERE n.target=e.target AND n.service=e.service AND n.id>e.id)
    AND NOT EXISTS(SELECT FROM soma_renewals r WHERE r.target=e.target AND r.service=e.service AND reviewed IS NULL)
    ORDER BY e.ends,e.id LIMIT 200`);
  let count = 0;
  for (const row of due.rows) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const owner = await c.query(
        `SELECT FROM users WHERE id=$1 AND is_active AND closed_at IS NULL
        AND account_owner_id IS NULL AND NOT coalesce(is_soma,false) FOR UPDATE SKIP LOCKED`,
        [row.target],
      );
      if (owner.rowCount) {
        const result = await c.query(
          `
          WITH current_event AS (
            SELECT *,coalesce(anchor_day,extract(day from ends)::int) AS anchor
            FROM soma_service_events WHERE target=$1 AND service=$2 ORDER BY id DESC LIMIT 1
          )
          INSERT INTO soma_service_events(target,service,plan,action,starts,ends,cents,units,months,
            actor,grace,discount,reason,auto_renew,renewed_from,anchor_day)
          SELECT e.target,e.service,e.plan,'courtesy',e.ends,
            least((date_trunc('month',e.ends::timestamp)+interval '1 month')::date+e.anchor-1,
              (date_trunc('month',e.ends::timestamp)+interval '2 months')::date-1),
            0,1,1,'SOMA',e.grace,greatest(1,round(p.cents::numeric/p.months)::int),
            'Renovación mensual de cortesía',true,e.id,e.anchor
          FROM current_event e JOIN soma_plans p ON p.code=e.plan
          WHERE e.id=$3 AND e.auto_renew AND e.ends<=${today}
            AND NOT EXISTS(SELECT FROM soma_renewals r WHERE r.target=e.target AND r.service=e.service AND reviewed IS NULL)
          ON CONFLICT (renewed_from) DO NOTHING`,
          [row.target, row.service, row.id],
        );
        count += result.rowCount ?? 0;
      }
      await c.query('COMMIT');
    } catch (error) {
      await c.query('ROLLBACK');
      throw error;
    } finally {
      c.release();
    }
  }
  return count;
}
