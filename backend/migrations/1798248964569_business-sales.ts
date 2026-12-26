import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE business_orders ADD COLUMN sale_cart uuid,
 ADD COLUMN discount bigint NOT NULL DEFAULT 0 CHECK(discount>=0),
 ADD CHECK (sale_cart IS NOT NULL OR discount=0),
 ADD FOREIGN KEY (business_id,sale_cart) REFERENCES business_carts DEFERRABLE INITIALLY DEFERRED;
 CREATE INDEX business_sale_orders ON business_orders(business_id,sale_cart) WHERE sale_cart IS NOT NULL;
 CREATE TABLE business_sale_payments(
   business_id uuid NOT NULL, cart uuid NOT NULL, sequence integer NOT NULL CHECK(sequence>0),
   cents bigint NOT NULL CHECK(cents<>0), method text NOT NULL CHECK(method IN ('cash','transfer')),
   reference text NOT NULL, proof bytea, created_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY(business_id,cart,sequence),
   FOREIGN KEY(business_id,cart) REFERENCES business_carts ON DELETE CASCADE
 );
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM business_orders WHERE sale_cart IS NOT NULL) THEN RAISE EXCEPTION 'Hay ventas agrupadas'; END IF; END $$;
 DROP TABLE business_sale_payments;
 ALTER TABLE business_orders DROP COLUMN sale_cart,DROP COLUMN discount;
 `);
}
