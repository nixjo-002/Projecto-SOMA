import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE soma_plans ADD COLUMN promo integer NOT NULL DEFAULT 0,
      ADD COLUMN promo_end date,
      ADD CHECK ((promo=0 AND promo_end IS NULL) OR
        (service<>'group' AND promo BETWEEN 1 AND cents-1 AND promo_end IS NOT NULL));
    ALTER TABLE soma_renewals ADD COLUMN promo integer NOT NULL DEFAULT 0
      CHECK (promo=0 OR (promo>0 AND previous IS NULL AND cents>0));
    ALTER TABLE soma_service_events ADD COLUMN trial integer
      CHECK (trial IS NULL OR (trial IN (7,14,30) AND action='courtesy' AND grace=0 AND ends=starts+trial));
    CREATE UNIQUE INDEX soma_one_trial ON soma_service_events(target,service) WHERE trial IS NOT NULL;
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN
      IF EXISTS(SELECT FROM soma_service_events WHERE trial IS NOT NULL)
        OR EXISTS(SELECT FROM soma_renewals WHERE promo>0)
        OR EXISTS(SELECT FROM soma_plans WHERE promo>0)
      THEN RAISE EXCEPTION 'Existen promociones o pruebas'; END IF;
    END $$;
    ALTER TABLE soma_service_events DROP COLUMN trial;
    ALTER TABLE soma_renewals DROP COLUMN promo;
    ALTER TABLE soma_plans DROP COLUMN promo, DROP COLUMN promo_end;
  `);
}
