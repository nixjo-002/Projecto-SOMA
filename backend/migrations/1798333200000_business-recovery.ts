import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_recipes ADD COLUMN request_id uuid, ADD COLUMN request_fingerprint text,
      ADD UNIQUE(business_id,request_id);
    ALTER TABLE business_stock_events DROP CONSTRAINT business_stock_events_kind_check,
      ADD CONSTRAINT business_stock_events_kind_check CHECK(kind IN ('purchase','discard','start','finish','opening','return','count'));
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_stock_events DROP CONSTRAINT business_stock_events_kind_check,
      ADD CONSTRAINT business_stock_events_kind_check CHECK(kind IN ('purchase','discard','start','finish','opening','return'));
    ALTER TABLE business_recipes DROP COLUMN request_id, DROP COLUMN request_fingerprint;
  `);
}
