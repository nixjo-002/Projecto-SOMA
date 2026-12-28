import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  // NULL conserva el flujo anterior sin inferir la actividad por los artículos.
  pgm.sql(`
    ALTER TABLE businesses ADD COLUMN activity text
      CHECK (activity IN ('preparations'));
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE businesses IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT FROM businesses WHERE activity IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay negocios con actividad configurada.'; END IF;
    END $$;
    ALTER TABLE businesses DROP COLUMN activity;
  `);
}
