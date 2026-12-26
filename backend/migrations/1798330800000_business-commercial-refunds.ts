import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  for (const table of ['business_collections', 'business_sale_payments']) {
    pgm.sql(`ALTER TABLE ${table}
      ADD COLUMN commercial boolean NOT NULL DEFAULT false,
      ADD CHECK (NOT commercial OR cents < 0)`);
  }
}

export function down(pgm: MigrationBuilder) {
  for (const table of ['business_collections', 'business_sale_payments']) {
    pgm.sql(`DO $$ BEGIN IF EXISTS(SELECT FROM ${table} WHERE commercial)
      THEN RAISE EXCEPTION 'Hay reembolsos definitivos registrados'; END IF; END $$;
      ALTER TABLE ${table} DROP COLUMN commercial`);
  }
}
