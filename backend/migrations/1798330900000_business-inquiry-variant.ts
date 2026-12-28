import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE business_inquiries ADD COLUMN variant_group text');
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`DO $$ BEGIN IF EXISTS(SELECT FROM business_inquiries WHERE variant_group IS NOT NULL)
      THEN RAISE EXCEPTION 'Existen solicitudes con variantes'; END IF; END $$;
      ALTER TABLE business_inquiries DROP COLUMN variant_group`);
}
