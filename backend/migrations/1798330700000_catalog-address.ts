import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE business_catalog_addresses (
      slug text PRIMARY KEY,
      business_id uuid NOT NULL REFERENCES business_catalogs ON DELETE CASCADE
    );
    CREATE INDEX catalog_address_owner ON business_catalog_addresses(business_id);
    ALTER TABLE business_catalogs ADD COLUMN slug text;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN IF EXISTS(SELECT FROM business_catalog_addresses) THEN RAISE EXCEPTION 'Hay enlaces de tiendas registrados'; END IF; END $$;
    ALTER TABLE business_catalogs DROP COLUMN slug;
    DROP TABLE business_catalog_addresses;
  `);
}
