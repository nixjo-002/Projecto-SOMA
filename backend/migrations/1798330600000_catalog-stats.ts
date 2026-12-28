import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE business_catalog_visits (
 business_id uuid NOT NULL REFERENCES business_catalogs ON DELETE CASCADE,
 visit uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 seen uuid[] NOT NULL, added uuid[] NOT NULL,
 PRIMARY KEY (business_id,visit)
 );
 CREATE INDEX catalog_visits_time ON business_catalog_visits(business_id,created_at);
 ALTER TABLE business_inquiries ADD COLUMN visit uuid, ADD COLUMN promo_kind text CHECK(promo_kind IN ('coupon','auto','combo')), ADD COLUMN list_price integer;
 CREATE INDEX catalog_request_time ON business_inquiries(business_id,created_at);
 CREATE INDEX catalog_request_visit ON business_inquiries(business_id,visit) WHERE visit IS NOT NULL;
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT FROM business_catalog_visits) OR EXISTS(SELECT FROM business_inquiries WHERE list_price IS NOT NULL OR visit IS NOT NULL) THEN RAISE EXCEPTION 'Hay estadísticas registradas'; END IF; END $$;
 DROP TABLE business_catalog_visits;
 DROP INDEX catalog_request_time;
 ALTER TABLE business_inquiries DROP COLUMN visit,DROP COLUMN promo_kind,DROP COLUMN list_price;
 `);
}
