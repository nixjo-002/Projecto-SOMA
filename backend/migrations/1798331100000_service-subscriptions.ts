import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE soma_plans (
 code text PRIMARY KEY, service text NOT NULL CHECK(service IN ('group','personal','business')),
 title text NOT NULL, cents integer NOT NULL CHECK(cents BETWEEN 1 AND 10000000),
 months integer NOT NULL DEFAULT 1 CHECK(months BETWEEN 1 AND 36),
 revision integer NOT NULL DEFAULT 1, UNIQUE(code,service));
 INSERT INTO soma_plans(code,service,title,cents) VALUES
 ('group','group','Administración de grupos',50),('personal','personal','Finanzas personales',250),
 ('business','business','Mi negocio',375),('web','business','Mi negocio con web',750);
 CREATE TABLE soma_service_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 target uuid NOT NULL, service text NOT NULL, plan text NOT NULL,
 FOREIGN KEY(plan,service) REFERENCES soma_plans(code,service),
 action text NOT NULL CHECK(action IN ('payment','pause','resume')),
 starts date NOT NULL, ends date NOT NULL CHECK(ends>starts),
 cents integer NOT NULL CHECK(cents>0), units integer NOT NULL CHECK(units>0),
 months integer NOT NULL, reference text, actor text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 CHECK((action='payment')=(reference IS NOT NULL)));
 CREATE UNIQUE INDEX soma_payment_reference ON soma_service_events(lower(reference)) WHERE reference IS NOT NULL;
 CREATE INDEX soma_service_latest ON soma_service_events(target,service,id DESC);
 CREATE FUNCTION soma_access(subject uuid, feature text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT CASE WHEN action='pause' OR ends <= (now() AT TIME ZONE 'America/Guayaquil')::date THEN 'off' ELSE plan END
 FROM soma_service_events WHERE target=subject AND service=feature ORDER BY id DESC LIMIT 1),'legacy')
 $$;
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`DO $$ BEGIN IF EXISTS(SELECT FROM soma_service_events) OR EXISTS(SELECT FROM soma_plans WHERE revision>1)
 THEN RAISE EXCEPTION 'Existen suscripciones o tarifas modificadas'; END IF; END $$;
 DROP FUNCTION soma_access(uuid,text); DROP TABLE soma_service_events,soma_plans`);
}
