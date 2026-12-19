import { MigrationBuilder } from 'node-pg-migrate';

/**
 * Un mismo socio puede tener dos cargos del mismo concepto y mes (docs/cuota-de-diciembre-en-enero.md):
 * en 2027 enero lleva la cuota de enero (vence el 12/01) y la de diciembre adelantada (vence el
 * 12/02, se paga por partes). `part` las distingue; todo cargo existente es la parte 0, así que
 * los ON CONFLICT de siempre (ahora con `part`) se comportan igual.
 */
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    ALTER TABLE charges ADD COLUMN IF NOT EXISTS part smallint NOT NULL DEFAULT 0;
    ALTER TABLE charges ADD CONSTRAINT unique_charge_part UNIQUE (group_id, user_id, period, type, part);
    -- Producción la llama unique_charge; una base nueva, charges_group_id_user_id_period_type_key.
    DO $$
    DECLARE name text;
    BEGIN
      FOR name IN
        SELECT con.conname FROM pg_constraint con
         WHERE con.conrelid = 'charges'::regclass AND con.contype = 'u'
           AND pg_get_constraintdef(con.oid) = 'UNIQUE (group_id, user_id, period, type)'
      LOOP
        EXECUTE format('ALTER TABLE charges DROP CONSTRAINT %I', name);
      END LOOP;
    END $$;
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    DELETE FROM charges WHERE part <> 0 AND COALESCE(paid_amount, 0) = 0;
    ALTER TABLE charges ADD CONSTRAINT unique_charge UNIQUE (group_id, user_id, period, type);
    ALTER TABLE charges DROP CONSTRAINT unique_charge_part;
    ALTER TABLE charges DROP COLUMN part;
  `);
}
