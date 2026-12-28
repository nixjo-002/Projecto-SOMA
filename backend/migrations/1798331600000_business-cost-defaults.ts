import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE businesses
      ADD COLUMN cost_defaults jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(cost_defaults)='object'),
      ADD COLUMN cost_revision integer NOT NULL DEFAULT 0 CHECK (cost_revision>=0);
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN
      IF EXISTS(SELECT FROM businesses WHERE cost_defaults <> '{}')
      THEN RAISE EXCEPTION 'Existen costos habituales guardados'; END IF;
    END $$;
    ALTER TABLE businesses DROP COLUMN cost_defaults, DROP COLUMN cost_revision;
  `);
}
