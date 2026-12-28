import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE business_customers (
   business_id uuid NOT NULL REFERENCES businesses ON DELETE CASCADE,
   id uuid DEFAULT gen_random_uuid(), name text NOT NULL, phone text NOT NULL,
   PRIMARY KEY (business_id,id)
 );
 CREATE TABLE business_orders (
   business_id uuid NOT NULL, quote uuid NOT NULL, customer uuid NOT NULL,
   delivery timestamptz NOT NULL, starts timestamptz NOT NULL, finishes timestamptz NOT NULL,
   notes text NOT NULL, status text NOT NULL DEFAULT 'confirmed'
     CHECK (status IN ('confirmed','preparing','ready','delivered','cancelled')),
   CHECK (starts <= finishes AND finishes <= delivery),
   PRIMARY KEY (business_id,quote),
   FOREIGN KEY (business_id,quote) REFERENCES business_quotes ON DELETE CASCADE,
   FOREIGN KEY (business_id,customer) REFERENCES business_customers ON DELETE CASCADE
 );
 CREATE INDEX business_orders_agenda ON business_orders(business_id,delivery);
 CREATE TABLE business_collections (
   business_id uuid NOT NULL, quote uuid NOT NULL, sequence integer NOT NULL CHECK(sequence>0),
   cents bigint NOT NULL CHECK(cents<>0),
   method text NOT NULL CHECK(method IN ('cash','transfer')),
   created_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY(business_id,quote,sequence),
   FOREIGN KEY(business_id,quote) REFERENCES business_orders ON DELETE CASCADE
 );
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(
    'DROP TABLE business_collections, business_orders, business_customers',
  );
}
