import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE business_supply_orders (
   business_id uuid NOT NULL REFERENCES businesses ON DELETE CASCADE,
   number integer NOT NULL CHECK(number>0),
   offer uuid NOT NULL, expected date NOT NULL,
   packs integer NOT NULL CHECK(packs>0), received integer NOT NULL DEFAULT 0,
   cancelled boolean NOT NULL DEFAULT false,
   CHECK(received BETWEEN 0 AND packs),
   PRIMARY KEY(business_id,number),
   FOREIGN KEY(business_id,offer) REFERENCES business_offers
 );
 CREATE UNIQUE INDEX business_supply_pending ON business_supply_orders(business_id,offer)
   WHERE NOT cancelled AND received<packs;
 ALTER TABLE business_cash ADD COLUMN supply integer,
   ADD CHECK(supply IS NULL OR kind='bill'),
   ADD FOREIGN KEY(business_id,supply) REFERENCES business_supply_orders;
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM business_supply_orders) THEN RAISE EXCEPTION 'Hay órdenes de compra'; END IF; END $$;
 ALTER TABLE business_cash DROP COLUMN supply;
 DROP TABLE business_supply_orders;
 `);
}
