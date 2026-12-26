import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE business_orders ADD COLUMN payment_due date');
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`DO $$ BEGIN IF EXISTS(SELECT FROM business_orders WHERE payment_due IS NOT NULL)
      THEN RAISE EXCEPTION 'Existen acuerdos de cobro'; END IF; END $$;
      ALTER TABLE business_orders DROP COLUMN payment_due`);
}
