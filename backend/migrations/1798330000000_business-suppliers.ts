import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE business_supplier_contacts (
      business_id uuid NOT NULL REFERENCES businesses ON DELETE CASCADE,
      supplier text NOT NULL, contact text NOT NULL, phone text NOT NULL,
      notes text NOT NULL, revision integer NOT NULL DEFAULT 1,
      PRIMARY KEY (business_id,supplier)
    );
    CREATE INDEX business_supplier_history ON business_stock_events
      (business_id,lower(detail->>'supplier'),version DESC) WHERE kind='purchase';
    ALTER TABLE business_lots ADD COLUMN purchased_offer uuid,
      ADD FOREIGN KEY (business_id,purchased_offer) REFERENCES business_offers,
      ADD CHECK (purchased_offer IS NULL OR offer IS NOT NULL);
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DROP TABLE business_supplier_contacts;
    DROP INDEX business_supplier_history;
    ALTER TABLE business_lots DROP COLUMN purchased_offer;
  `);
}
