import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`ALTER TABLE business_lots DROP CONSTRAINT business_lots_check1,
 ADD COLUMN batch_version integer,
 ADD FOREIGN KEY (business_id,batch_version) REFERENCES business_stock_events(business_id,version),
 ADD CONSTRAINT business_lots_origin CHECK (
 (offer IS NOT NULL AND recipe IS NULL AND source IS NULL AND batch_version IS NULL) OR
 (recipe IS NOT NULL AND offer IS NULL AND num_nonnulls(source,batch_version)=1)
 )`);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`ALTER TABLE business_lots DROP CONSTRAINT business_lots_origin,
 ADD CONSTRAINT business_lots_check1 CHECK (
 (offer IS NOT NULL AND recipe IS NULL AND source IS NULL) OR
 (recipe IS NOT NULL AND source IS NOT NULL AND offer IS NULL)),
 DROP COLUMN batch_version`);
}
