import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE business_lots ADD COLUMN expiry date;
 ALTER TABLE business_offers ADD COLUMN minimum bigint NOT NULL DEFAULT 0 CHECK(minimum>=0);
 CREATE INDEX business_recent_losses ON business_stock_events(business_id,created_at) WHERE kind='discard';
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM business_lots WHERE expiry IS NOT NULL) OR EXISTS(SELECT 1 FROM business_offers WHERE minimum>0) THEN RAISE EXCEPTION 'Hay caducidades o mínimos registrados'; END IF; END $$;
 DROP INDEX business_recent_losses;
 ALTER TABLE business_offers DROP COLUMN minimum;
 ALTER TABLE business_lots DROP COLUMN expiry;
 `);
}
