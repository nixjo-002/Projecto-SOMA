import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_orders ADD COLUMN completed_at timestamptz;
    CREATE INDEX business_orders_completed ON business_orders(business_id, completed_at);
    CREATE INDEX business_collections_month ON business_collections(business_id, created_at);
    CREATE INDEX business_stock_month ON business_stock_events(business_id, created_at);
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DROP INDEX business_stock_month, business_collections_month;
    ALTER TABLE business_orders DROP COLUMN completed_at;
  `);
}
