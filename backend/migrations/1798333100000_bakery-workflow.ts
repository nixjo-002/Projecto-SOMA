import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE businesses ADD COLUMN inventory_strict boolean NOT NULL DEFAULT false,
      ADD COLUMN inventory_paused_at timestamptz;
    UPDATE businesses SET inventory_strict=true WHERE inventory_mode='strict';
    ALTER TABLE business_orders ADD COLUMN revisions jsonb NOT NULL DEFAULT '[]';
    ALTER TABLE business_stock_events DROP CONSTRAINT business_stock_events_kind_check,
      ADD CONSTRAINT business_stock_events_kind_check CHECK(kind IN ('purchase','discard','start','finish','opening','return'));
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN IF EXISTS(SELECT FROM business_orders WHERE revisions <> '[]') THEN RAISE EXCEPTION 'Hay cambios de pedido registrados'; END IF; END $$;
    ALTER TABLE business_stock_events DROP CONSTRAINT business_stock_events_kind_check,
      ADD CONSTRAINT business_stock_events_kind_check CHECK(kind IN ('purchase','discard','start','finish','opening'));
    ALTER TABLE business_orders DROP COLUMN revisions;
    ALTER TABLE businesses DROP COLUMN inventory_strict, DROP COLUMN inventory_paused_at;
  `);
}
