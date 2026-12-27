import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE businesses ADD COLUMN panel_identity jsonb');
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`DO $$ BEGIN
    IF EXISTS(SELECT FROM businesses WHERE panel_identity IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay identidades de negocios guardadas'; END IF;
    END $$;
    ALTER TABLE businesses DROP COLUMN panel_identity`);
}
