import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_offers ADD COLUMN icon varchar(32);
    ALTER TABLE business_products ADD COLUMN icon varchar(32);
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_products DROP COLUMN icon;
    ALTER TABLE business_offers DROP COLUMN icon;
  `);
}
