import type { MigrationBuilder } from 'node-pg-migrate';

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    CREATE TABLE store_review_access (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      group_id uuid NOT NULL REFERENCES savings_groups(id) ON DELETE CASCADE,
      nonce uuid NOT NULL DEFAULT gen_random_uuid()
    );
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql('DROP TABLE store_review_access');
}
