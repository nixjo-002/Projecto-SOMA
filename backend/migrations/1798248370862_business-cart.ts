import type { MigrationBuilder } from 'node-pg-migrate';
export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE business_catalogs
   ADD COLUMN accent text NOT NULL DEFAULT '',
   ADD COLUMN logo text NOT NULL DEFAULT '',
   ADD COLUMN categories jsonb NOT NULL DEFAULT '{}',
   ADD COLUMN closed text[] NOT NULL DEFAULT '{}';
 CREATE TABLE business_carts (
   business_id uuid NOT NULL REFERENCES business_catalogs ON DELETE CASCADE,
   id uuid NOT NULL, tracking uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
   PRIMARY KEY (business_id,id)
 );
 ALTER TABLE business_inquiries ADD COLUMN cart uuid,
   ADD FOREIGN KEY(business_id,cart) REFERENCES business_carts DEFERRABLE INITIALLY DEFERRED,
   ADD UNIQUE (business_id,cart,product);
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE business_inquiries DROP COLUMN cart;
 DROP TABLE business_carts;
 ALTER TABLE business_catalogs DROP COLUMN accent,DROP COLUMN logo,DROP COLUMN categories,DROP COLUMN closed;
 `);
}
