import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE business_catalog_images
 ADD COLUMN title text NOT NULL DEFAULT 'Imagen',
 ADD COLUMN kind text NOT NULL DEFAULT 'photo' CHECK(kind IN ('photo','cover','logo','promo')),
 ADD COLUMN favorite boolean NOT NULL DEFAULT false,
 ADD COLUMN logo_webp text;
 UPDATE business_catalog_images i SET kind='cover', title='Portada'
 FROM business_catalogs c WHERE i.business_id=c.business_id AND i.id::text IN (c.profile->>'cover',c.profile->>'mobileCover');
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM business_catalog_images) THEN RAISE EXCEPTION 'La biblioteca contiene imágenes'; END IF; END $$;
 ALTER TABLE business_catalog_images DROP COLUMN title,DROP COLUMN kind,DROP COLUMN favorite,DROP COLUMN logo_webp;
 `);
}
