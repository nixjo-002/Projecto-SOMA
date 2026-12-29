import type { MigrationBuilder } from 'node-pg-migrate';

// Las salidas históricas conservan la posibilidad de devolución.
export function up(pgm: MigrationBuilder) {
  pgm.sql(
    'ALTER TABLE liquidity_movements ADD COLUMN recoverable boolean NOT NULL DEFAULT true',
  );
}

export function down(pgm: MigrationBuilder) {
  pgm.sql('ALTER TABLE liquidity_movements DROP COLUMN recoverable');
}
