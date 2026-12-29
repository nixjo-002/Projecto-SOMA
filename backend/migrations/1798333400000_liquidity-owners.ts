import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE liquidity_owners (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      group_id uuid NOT NULL REFERENCES savings_groups(id) ON DELETE CASCADE,
      user_id uuid REFERENCES users(id),
      name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 150),
      UNIQUE (group_id, id),
      UNIQUE (group_id, user_id)
    );
    CREATE UNIQUE INDEX liquidity_external_name ON liquidity_owners(group_id, lower(name)) WHERE user_id IS NULL;
    ALTER TABLE liquidity_movements ADD COLUMN owner_id uuid,
      ADD FOREIGN KEY (group_id, owner_id) REFERENCES liquidity_owners(group_id, id),
      ADD CHECK (owner_id IS NULL OR type = 'out');
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE liquidity_movements DROP COLUMN owner_id; DROP TABLE liquidity_owners');
}
