import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE soma_renewals ALTER COLUMN previous DROP NOT NULL;
    CREATE TABLE soma_payment_instructions (
      singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
      instructions text NOT NULL DEFAULT '' CHECK(length(instructions)<=800),
      revision integer NOT NULL DEFAULT 0,
      actor text, updated timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO soma_payment_instructions DEFAULT VALUES;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DO $$ BEGIN
      IF EXISTS(SELECT FROM soma_payment_instructions WHERE revision>0) THEN
        RAISE EXCEPTION 'Hay instrucciones de pago configuradas';
      END IF;
    END $$;
    ALTER TABLE soma_renewals ALTER COLUMN previous SET NOT NULL;
    DROP TABLE soma_payment_instructions;
  `);
}
