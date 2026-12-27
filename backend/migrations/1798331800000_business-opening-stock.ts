import type { MigrationBuilder } from 'node-pg-migrate';

function kinds(pgm: MigrationBuilder, opening: boolean) {
  pgm.sql(`
    ALTER TABLE business_stock_events DROP CONSTRAINT business_stock_events_kind_check,
    ADD CONSTRAINT business_stock_events_kind_check
      CHECK (kind IN ('purchase','discard','start','finish'${opening ? ",'opening'" : ''}));
  `);
}

export function up(pgm: MigrationBuilder) {
  kinds(pgm, true);
  pgm.sql(`CREATE UNIQUE INDEX business_opening_once
    ON business_stock_events (business_id, (detail->>'offer')) WHERE kind='opening'`);
}

export function down(pgm: MigrationBuilder) {
  // Fail safely if an opening has already been recorded.
  kinds(pgm, false);
  pgm.sql('DROP INDEX business_opening_once');
}
