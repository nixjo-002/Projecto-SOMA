import { createHmac } from 'crypto';
import type { DatabaseService } from '../database.service';

// Provisioned only by the operator. Rotate nonce to replace the private Play
// credential. Never return it in an API response or send it through messaging.
export async function storeReviewCode(
  db: Pick<DatabaseService, 'query'>,
  subject: string,
): Promise<string> {
  const result = await db.query(
    `SELECT r.nonce FROM store_review_access r
       JOIN users u ON u.id = r.user_id
       JOIN savings_groups g ON g.id = r.group_id
       JOIN group_members m ON m.group_id = g.id AND m.user_id = u.id
      WHERE r.user_id = $1 AND u.telefono IS NULL AND u.is_active
        AND u.email = 'play-review@soma.invalid' AND u.cedula = '0000000020'
        AND g.slug = 'soma-demo' AND m.is_group_admin
        AND NOT EXISTS (SELECT 1 FROM group_members other
                         WHERE other.user_id = u.id AND other.group_id <> g.id)
        AND NOT EXISTS (SELECT 1 FROM group_members member
                         JOIN users person ON person.id = member.user_id
                         WHERE member.group_id = g.id AND
                           (person.email NOT LIKE '%@soma.invalid' OR person.telefono IS NOT NULL))`,
    [subject],
  );
  const row = result.rows[0] as { nonce: string } | undefined;
  const key = process.env.JWT_SECRET;
  if (!row?.nonce || !key) return '';
  const digest = createHmac('sha256', key)
    .update(`store-review:${subject}:${row.nonce}`)
    .digest();
  return String(100000 + (digest.readUInt32BE() % 900000));
}
