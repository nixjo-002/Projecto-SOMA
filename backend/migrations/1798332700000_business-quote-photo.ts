import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE business_quotes ADD COLUMN photo bytea');
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE business_quotes IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT FROM business_quotes WHERE photo IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay fotos de referencia en cotizaciones.'; END IF;
    END $$;
    ALTER TABLE business_quotes DROP COLUMN photo;
  `);
}
