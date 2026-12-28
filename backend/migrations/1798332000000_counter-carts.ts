import type { MigrationBuilder } from 'node-pg-migrate';

// El mostrador también agrupa ventas en negocios sin catálogo web.
export function up(pgm: MigrationBuilder) {
  pgm.sql(`ALTER TABLE business_carts DROP CONSTRAINT business_carts_business_id_fkey,
    ADD FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE`);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`ALTER TABLE business_carts DROP CONSTRAINT business_carts_business_id_fkey,
    ADD FOREIGN KEY (business_id) REFERENCES business_catalogs(business_id) ON DELETE CASCADE`);
}
