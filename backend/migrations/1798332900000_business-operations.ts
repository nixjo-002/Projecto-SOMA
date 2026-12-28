import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE business_extra_links (
      business_id uuid NOT NULL, sequence integer NOT NULL, quote uuid NOT NULL,
      linked_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (business_id, sequence),
      FOREIGN KEY (business_id, sequence) REFERENCES business_cash ON DELETE CASCADE,
      FOREIGN KEY (business_id, quote) REFERENCES business_orders ON DELETE CASCADE
    );
    CREATE INDEX business_extra_order ON business_extra_links(business_id,quote);
    ALTER TABLE business_orders ADD COLUMN pickup_history jsonb NOT NULL DEFAULT '[]';
    ALTER TABLE business_collections ADD COLUMN correction boolean,
      ADD CHECK (correction IS NULL OR (cents < 0 AND NOT commercial));
    ALTER TABLE business_sale_payments ADD COLUMN correction boolean,
      ADD CHECK (correction IS NULL OR (cents < 0 AND NOT commercial));
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN
      IF EXISTS (SELECT FROM business_extra_links)
        OR EXISTS (SELECT FROM business_orders WHERE pickup_history <> '[]')
        OR EXISTS (SELECT FROM business_collections WHERE correction IS NOT NULL)
        OR EXISTS (SELECT FROM business_sale_payments WHERE correction IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay vínculos, cambios de entrega o ajustes registrados.'; END IF;
    END $$;
    DROP TABLE business_extra_links;
    ALTER TABLE business_orders DROP COLUMN pickup_history;
    ALTER TABLE business_collections DROP COLUMN correction;
    ALTER TABLE business_sale_payments DROP COLUMN correction;
  `);
}
