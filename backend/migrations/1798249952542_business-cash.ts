import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
 CREATE TABLE business_cash(
 business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 sequence integer NOT NULL CHECK(sequence>0),
 day date NOT NULL DEFAULT (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date,
 kind text NOT NULL CHECK(kind IN ('expense','bill','payment','deposit','withdrawal','close')),
 label text NOT NULL, cents integer NOT NULL,
 due date, bill integer, snapshot jsonb,
 PRIMARY KEY(business_id,sequence),
 FOREIGN KEY(business_id,bill) REFERENCES business_cash(business_id,sequence),
 CHECK ((kind='bill')=(due IS NOT NULL)),
 CHECK ((kind='payment')=(bill IS NOT NULL)),
 CHECK ((kind='close')=(snapshot IS NOT NULL)),
 CHECK (CASE WHEN kind='close' THEN cents=0 ELSE cents>0 END)
 );
 CREATE UNIQUE INDEX business_month_closed ON business_cash(business_id,label) WHERE kind='close';
 `);
}
export function down(pgm: MigrationBuilder) {
  pgm.sql(`
 DO $$ BEGIN IF EXISTS(SELECT 1 FROM business_cash) THEN RAISE EXCEPTION 'Hay movimientos de caja'; END IF; END $$;
 DROP TABLE business_cash;
 `);
}
