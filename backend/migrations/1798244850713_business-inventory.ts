import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE businesses ADD COLUMN stock_version integer NOT NULL DEFAULT 0;
 ALTER TABLE business_orders ADD COLUMN production jsonb;
 CREATE TABLE business_lots (
   business_id uuid NOT NULL REFERENCES businesses ON DELETE CASCADE,
   id uuid DEFAULT gen_random_uuid(), offer uuid, recipe uuid,
   source uuid, created_at timestamptz NOT NULL DEFAULT now(),
   amount bigint NOT NULL CHECK(amount>0),
   remaining bigint NOT NULL CHECK(remaining>=0 AND remaining<=amount),
   cents bigint NOT NULL CHECK(cents>=0),
   CHECK ((offer IS NOT NULL AND recipe IS NULL AND source IS NULL) OR
          (recipe IS NOT NULL AND source IS NOT NULL AND offer IS NULL)),
   PRIMARY KEY(business_id,id),
   FOREIGN KEY(business_id,offer) REFERENCES business_offers,
   FOREIGN KEY(business_id,recipe) REFERENCES business_recipes,
   FOREIGN KEY(business_id,source) REFERENCES business_orders
 );
 CREATE INDEX business_lots_fifo ON business_lots(business_id,created_at,id) WHERE remaining>0;
 CREATE TABLE business_stock_events (
   business_id uuid NOT NULL REFERENCES businesses ON DELETE CASCADE,
   version integer NOT NULL, kind text NOT NULL CHECK(kind IN ('purchase','discard','start','finish')),
   quote uuid, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY(business_id,version),
   FOREIGN KEY(business_id,quote) REFERENCES business_orders
 );
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(
    'DROP TABLE business_stock_events, business_lots; ALTER TABLE business_orders DROP COLUMN production; ALTER TABLE businesses DROP COLUMN stock_version;',
  );
}
