import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE business_memberships
      DROP CONSTRAINT business_memberships_role_check,
      ADD CONSTRAINT business_memberships_role_check CHECK(role IN ('owner','manager','seller','operator')),
      ADD COLUMN revision uuid NOT NULL DEFAULT gen_random_uuid(),
      ADD COLUMN owner_user uuid GENERATED ALWAYS AS (CASE WHEN role='owner' THEN user_id END) STORED,
      ADD CONSTRAINT business_owner_key UNIQUE (business_id,owner_user);
    -- La pertenencia de un empleado nunca puede satisfacer la referencia al titular.
    ALTER TABLE businesses DROP CONSTRAINT business_requires_owner,
      ADD CONSTRAINT business_requires_owner FOREIGN KEY(id,owner_id)
      REFERENCES business_memberships(business_id,owner_user) DEFERRABLE INITIALLY DEFERRED;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE business_memberships IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT FROM business_memberships WHERE role<>'owner')
      THEN RAISE EXCEPTION 'Quedan miembros del equipo. No se puede revertir.';
      END IF;
    END $$;
    ALTER TABLE businesses DROP CONSTRAINT business_requires_owner,
      ADD CONSTRAINT business_requires_owner FOREIGN KEY(id,owner_id)
      REFERENCES business_memberships(business_id,user_id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE business_memberships DROP COLUMN revision, DROP COLUMN owner_user,
      DROP CONSTRAINT business_memberships_role_check,
      ADD CONSTRAINT business_memberships_role_check CHECK(role='owner');
  `);
}
