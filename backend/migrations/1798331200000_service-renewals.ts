import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE soma_plans ADD COLUMN grace integer NOT NULL DEFAULT 0 CHECK(grace BETWEEN 0 AND 30);
 ALTER TABLE soma_service_events ADD COLUMN grace integer NOT NULL DEFAULT 0 CHECK(grace BETWEEN 0 AND 30);
 CREATE TABLE soma_renewals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),target uuid NOT NULL REFERENCES users(id),
 plan text NOT NULL,service text NOT NULL CHECK(service IN ('personal','business')),
 FOREIGN KEY(plan,service) REFERENCES soma_plans(code,service),
 previous bigint NOT NULL REFERENCES soma_service_events(id),
 cents integer NOT NULL, months integer NOT NULL, grace integer NOT NULL,
 reference text NOT NULL,proof bytea NOT NULL,submitted timestamptz NOT NULL DEFAULT now(),
 reviewed timestamptz,actor text,reason text,payment bigint UNIQUE REFERENCES soma_service_events(id),
 CHECK((reviewed IS NULL AND payment IS NULL AND reason IS NULL) OR
 (reviewed IS NOT NULL AND num_nonnulls(payment,reason)=1)));
 CREATE UNIQUE INDEX soma_renewal_open ON soma_renewals(target,service) WHERE reviewed IS NULL;
 CREATE INDEX soma_renewal_recent ON soma_renewals(target,service,submitted DESC);
 CREATE OR REPLACE FUNCTION soma_access(subject uuid, feature text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT CASE WHEN action='pause' OR ends+grace <= (now() AT TIME ZONE 'America/Guayaquil')::date THEN 'off' ELSE plan END
 FROM soma_service_events WHERE target=subject AND service=feature ORDER BY id DESC LIMIT 1),'legacy')
 $$;`);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`DO $$ BEGIN IF EXISTS(SELECT FROM soma_renewals) OR EXISTS(SELECT FROM soma_plans WHERE grace>0) OR EXISTS(SELECT FROM soma_service_events WHERE grace>0) THEN RAISE EXCEPTION 'Existen renovaciones o periodos de gracia'; END IF; END $$;
 CREATE OR REPLACE FUNCTION soma_access(subject uuid, feature text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT CASE WHEN action='pause' OR ends <= (now() AT TIME ZONE 'America/Guayaquil')::date THEN 'off' ELSE plan END
 FROM soma_service_events WHERE target=subject AND service=feature ORDER BY id DESC LIMIT 1),'legacy')
 $$;
 DROP TABLE soma_renewals;
 ALTER TABLE soma_service_events DROP COLUMN grace;
 ALTER TABLE soma_plans DROP COLUMN grace;`);
}
