import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE business_catalogs (
   business_id uuid PRIMARY KEY REFERENCES businesses ON DELETE CASCADE,
   code uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
   version int NOT NULL DEFAULT 1, enabled boolean NOT NULL,
   theme text NOT NULL CHECK(theme IN ('miel','bosque')), intro text NOT NULL,
   products uuid[] NOT NULL
 );
 CREATE TABLE business_inquiries (
   business_id uuid NOT NULL REFERENCES business_catalogs ON DELETE CASCADE,
   id uuid NOT NULL, product uuid NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10000),
   price int NOT NULL CHECK(price>0), name text NOT NULL, phone text NOT NULL,
   delivery timestamp NOT NULL, notes text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
   quote uuid, archived boolean NOT NULL DEFAULT false,
   PRIMARY KEY(business_id,id), UNIQUE(business_id,quote),
   FOREIGN KEY(business_id,product) REFERENCES business_products DEFERRABLE INITIALLY DEFERRED,
   FOREIGN KEY(business_id,quote) REFERENCES business_quotes DEFERRABLE INITIALLY DEFERRED
 );
 CREATE INDEX business_inquiries_open ON business_inquiries(business_id,created_at) WHERE NOT archived;
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql('DROP TABLE business_inquiries, business_catalogs');
}
