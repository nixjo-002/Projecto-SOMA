import { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE soma_service_events
      ADD COLUMN auto_renew boolean NOT NULL DEFAULT false,
      ADD COLUMN renewed_from bigint UNIQUE REFERENCES soma_service_events(id),
      ADD COLUMN renewal_actor text,
      ADD COLUMN anchor_day integer CHECK(anchor_day BETWEEN 1 AND 31),
      ADD CONSTRAINT monthly_courtesy CHECK (
        (NOT auto_renew AND renewed_from IS NULL) OR
        (action='courtesy' AND trial IS NULL AND service IN ('personal','business') AND cents=0)
      );
    CREATE INDEX soma_courtesy_due ON soma_service_events(ends) WHERE auto_renew;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN IF EXISTS(SELECT FROM soma_service_events WHERE auto_renew OR renewed_from IS NOT NULL)
      THEN RAISE EXCEPTION 'Hay cortesías con renovación mensual'; END IF; END $$;
    ALTER TABLE soma_service_events DROP CONSTRAINT monthly_courtesy,
      DROP COLUMN auto_renew, DROP COLUMN renewed_from, DROP COLUMN renewal_actor, DROP COLUMN anchor_day;
  `);
}
