import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_products ADD COLUMN stock_offer uuid,
      ADD CONSTRAINT business_product_stock_offer FOREIGN KEY(business_id,stock_offer)
        REFERENCES business_offers(business_id,id),
      ADD CONSTRAINT business_resale_unit CHECK(stock_offer IS NULL OR (recipe IS NULL AND portions=1));
    CREATE INDEX business_resale_lots ON business_lots(business_id,offer,expiry,created_at,id)
      WHERE remaining>0 AND offer IS NOT NULL;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE business_products IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT FROM business_products WHERE stock_offer IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay productos vinculados al inventario de compras.'; END IF;
    END $$;
    DROP INDEX business_resale_lots;
    ALTER TABLE business_products DROP COLUMN stock_offer;
  `);
}
