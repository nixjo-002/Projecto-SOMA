import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_cash ADD COLUMN extra_quote uuid,
      ADD CONSTRAINT business_extra_expense CHECK (extra_quote IS NULL OR kind='expense'),
      ADD FOREIGN KEY (business_id,extra_quote) REFERENCES business_orders(business_id,quote);
    CREATE UNIQUE INDEX business_paid_extra ON business_cash(business_id,extra_quote)
      WHERE extra_quote IS NOT NULL;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE business_cash IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT FROM business_cash WHERE extra_quote IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay pagos vinculados a adicionales de pedidos.'; END IF;
    END $$;
    ALTER TABLE business_cash DROP COLUMN extra_quote;
  `);
}
