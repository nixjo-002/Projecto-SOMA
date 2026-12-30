import { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE personal_soma_custody (
      group_id uuid NOT NULL REFERENCES savings_groups(id) ON DELETE CASCADE,
      movement_id text NOT NULL,
      user_id uuid NOT NULL REFERENCES users(id),
      recorded_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (group_id, movement_id)
    );
    CREATE INDEX personal_soma_custody_user ON personal_soma_custody(user_id, group_id);
  `);
}
