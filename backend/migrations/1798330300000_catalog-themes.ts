import type { MigrationBuilder } from 'node-pg-migrate';

function themes(pgm: MigrationBuilder, values: string) {
  pgm.sql(`ALTER TABLE business_catalogs
    DROP CONSTRAINT business_catalogs_theme_check,
    ADD CONSTRAINT business_catalogs_theme_check CHECK(theme IN (${values}));`);
}

export function up(pgm: MigrationBuilder) {
  themes(pgm, "'miel','bosque','ebano','lino','brasa','estudio'");
}
export function down(pgm: MigrationBuilder) {
  themes(pgm, "'miel','bosque'");
}
