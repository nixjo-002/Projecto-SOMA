import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE business_invoices(
 business_id uuid REFERENCES businesses ON DELETE CASCADE,
 ruc text NOT NULL, number text NOT NULL, access_key text, supplier text NOT NULL,
 issued date NOT NULL, purchased date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 cents integer NOT NULL CHECK(cents>0), paid integer NOT NULL CHECK(paid BETWEEN 0 AND cents),
 bill integer, lines jsonb NOT NULL,
 PRIMARY KEY(business_id,ruc,number), UNIQUE(business_id,access_key), UNIQUE(business_id,bill),
 FOREIGN KEY(business_id,bill) REFERENCES business_cash(business_id,sequence)
 );
 CREATE TABLE business_invoice_aliases(
 business_id uuid REFERENCES businesses ON DELETE CASCADE,
 ruc text NOT NULL, code text NOT NULL, description text NOT NULL,
 unit text NOT NULL,size integer NOT NULL,offer uuid NOT NULL,
 PRIMARY KEY(business_id,ruc,code,description,unit,size),
 FOREIGN KEY(business_id,offer) REFERENCES business_offers(business_id,id)
 );`);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`DO $$ BEGIN IF EXISTS (SELECT FROM business_invoices) THEN RAISE EXCEPTION 'Hay facturas registradas'; END IF; END $$;
 DROP TABLE business_invoice_aliases,business_invoices;`);
}
