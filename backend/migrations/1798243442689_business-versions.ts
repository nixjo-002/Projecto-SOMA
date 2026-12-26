import type { MigrationBuilder } from 'node-pg-migrate';

const tables = ['business_recipes', 'business_products'];
export function up(pgm: MigrationBuilder) {
  for (const table of tables) {
    pgm.sql(`ALTER TABLE ${table}
      ADD COLUMN family uuid NOT NULL DEFAULT gen_random_uuid(),
      ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision > 0),
      ADD UNIQUE (business_id, family, revision)`);
  }
  pgm.sql(
    `ALTER TABLE business_recipes ADD COLUMN components jsonb NOT NULL DEFAULT '[]'::jsonb`,
  );
}
export function down(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE business_recipes DROP COLUMN components');
  for (const table of tables) {
    pgm.sql(`ALTER TABLE ${table} DROP COLUMN family, DROP COLUMN revision`);
  }
}
