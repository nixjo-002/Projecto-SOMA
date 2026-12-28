import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_catalogs
      ADD COLUMN profile jsonb NOT NULL DEFAULT '{}',
      ADD COLUMN listings jsonb NOT NULL DEFAULT '{}',
      DROP CONSTRAINT business_catalogs_theme_check,
      ADD CONSTRAINT business_catalogs_theme_check CHECK(theme IN ('miel','bosque','ebano','lino','brasa','estudio','costa','tinta'));
    CREATE TABLE business_catalog_images(
      business_id uuid REFERENCES businesses ON DELETE CASCADE,
      id uuid DEFAULT gen_random_uuid(),
      photo bytea NOT NULL, thumb text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(business_id,id)
    );
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN IF EXISTS(SELECT 1 FROM business_catalogs WHERE profile<>'{}' OR listings<>'{}') OR EXISTS(SELECT 1 FROM business_catalog_images) THEN RAISE EXCEPTION 'Hay diseños o fotos guardados'; END IF; END $$;
    DROP TABLE business_catalog_images;
    ALTER TABLE business_catalogs DROP COLUMN profile, DROP COLUMN listings,
      DROP CONSTRAINT business_catalogs_theme_check,
      ADD CONSTRAINT business_catalogs_theme_check CHECK(theme IN ('miel','bosque','ebano','lino','brasa','estudio'));
  `);
}
