import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_recipes
      ADD COLUMN photo bytea,
      ADD COLUMN stages jsonb NOT NULL DEFAULT '[]'::jsonb;
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM business_recipes WHERE photo IS NOT NULL OR stages <> '[]'::jsonb)
      THEN RAISE EXCEPTION 'Hay recetas con fotos o etapas'; END IF;
    END $$;
    ALTER TABLE business_recipes DROP COLUMN photo, DROP COLUMN stages;
  `);
}
