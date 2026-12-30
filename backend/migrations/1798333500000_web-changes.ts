import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 ALTER TABLE soma_service_events
 DROP CONSTRAINT soma_service_events_action_check,
 ADD COLUMN web_until date,
 ADD COLUMN web_change text,
 ADD CONSTRAINT soma_service_events_action_check CHECK(action IN ('payment','pause','resume','courtesy','change')),
 ADD CHECK (web_until IS NULL OR (plan='business' AND web_until<=ends)),
 ADD CHECK ((action='change')=(coalesce(web_change,'') IN ('cancel','restore'))),
 ADD CHECK (web_change IS NULL OR (service='business' AND (
   (web_change='cancel' AND plan='business' AND web_until IS NOT NULL) OR
   (web_change='restore' AND plan='web') OR
   (web_change='upgrade' AND plan='web' AND action='payment'))));
 ALTER TABLE soma_renewals ADD COLUMN upgrade_end date CHECK(upgrade_end IS NULL OR (previous IS NOT NULL AND plan='web'));
 CREATE OR REPLACE FUNCTION soma_access(subject uuid, feature text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT CASE WHEN action='pause' OR ends+grace <= (now() AT TIME ZONE 'America/Guayaquil')::date THEN 'off'
 WHEN web_until > (now() AT TIME ZONE 'America/Guayaquil')::date THEN 'web' ELSE plan END
 FROM soma_service_events WHERE target=subject AND service=feature ORDER BY id DESC LIMIT 1),'legacy')
 $$;`);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT FROM soma_service_events WHERE web_change IS NOT NULL OR web_until IS NOT NULL) OR EXISTS(SELECT FROM soma_renewals WHERE upgrade_end IS NOT NULL) THEN RAISE EXCEPTION 'Existen cambios de Web registrados'; END IF; END $$;
 CREATE OR REPLACE FUNCTION soma_access(subject uuid, feature text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT CASE WHEN action='pause' OR ends+grace <= (now() AT TIME ZONE 'America/Guayaquil')::date THEN 'off' ELSE plan END
 FROM soma_service_events WHERE target=subject AND service=feature ORDER BY id DESC LIMIT 1),'legacy')
 $$;
 ALTER TABLE soma_renewals DROP COLUMN upgrade_end;
 ALTER TABLE soma_service_events DROP CONSTRAINT soma_service_events_action_check, DROP COLUMN web_until, DROP COLUMN web_change,
 ADD CONSTRAINT soma_service_events_action_check CHECK(action IN ('payment','pause','resume','courtesy'));`);
}
