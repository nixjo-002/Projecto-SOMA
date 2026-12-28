import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`ALTER TABLE businesses
    ADD COLUMN inventory_mode text NOT NULL DEFAULT 'flexible' CHECK (inventory_mode IN ('off','flexible','strict')),
    ADD COLUMN manual_products boolean NOT NULL DEFAULT false`);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(
    'ALTER TABLE businesses DROP COLUMN inventory_mode, DROP COLUMN manual_products',
  );
}
