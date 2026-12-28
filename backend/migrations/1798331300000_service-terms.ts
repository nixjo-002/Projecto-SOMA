import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
  ALTER TABLE soma_plans ADD COLUMN reminder integer NOT NULL DEFAULT 7 CHECK(reminder BETWEEN 1 AND 30);
  CREATE TABLE soma_plan_changes(
    plan text NOT NULL REFERENCES soma_plans(code), revision integer NOT NULL,
    actor text NOT NULL, created timestamptz NOT NULL DEFAULT now(),
    before_terms jsonb NOT NULL, after_terms jsonb NOT NULL, PRIMARY KEY(plan,revision)
  );
  ALTER TABLE soma_service_events
    DROP CONSTRAINT soma_service_events_action_check,
    DROP CONSTRAINT soma_service_events_cents_check,
    ADD COLUMN discount integer NOT NULL DEFAULT 0,
    ADD COLUMN reason text,
    ADD CONSTRAINT soma_service_events_action_check CHECK(action IN ('payment','pause','resume','courtesy')),
    ADD CONSTRAINT soma_service_events_cents_check CHECK(cents>=0 AND (action<>'payment' OR cents>0)
      AND (action<>'courtesy' OR (discount>0 AND cents=0))),
    ADD CONSTRAINT soma_discount_check CHECK(discount>=0 AND
      ((discount=0 AND reason IS NULL) OR
       (discount>0 AND action IN ('payment','courtesy') AND length(trim(coalesce(reason,''))) BETWEEN 1 AND 200)));
  `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
  DO $$ BEGIN
    IF EXISTS(SELECT FROM soma_plan_changes) OR EXISTS(SELECT FROM soma_service_events WHERE discount>0)
    THEN RAISE EXCEPTION 'Existen cambios de tarifa o beneficios registrados'; END IF;
  END $$;
  DROP TABLE soma_plan_changes;
  ALTER TABLE soma_plans DROP COLUMN reminder;
  ALTER TABLE soma_service_events DROP CONSTRAINT soma_service_events_action_check,
    DROP CONSTRAINT soma_service_events_cents_check, DROP COLUMN discount, DROP COLUMN reason,
    ADD CONSTRAINT soma_service_events_action_check CHECK(action IN ('payment','pause','resume')),
    ADD CONSTRAINT soma_service_events_cents_check CHECK(cents>0);
  `);
}
