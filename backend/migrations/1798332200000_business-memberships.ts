import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    -- Serializa el relleno con las altas de la versión anterior del servidor.
    LOCK TABLE businesses IN SHARE ROW EXCLUSIVE MODE;
    CREATE TABLE business_memberships (
      business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role text NOT NULL CHECK (role = 'owner'),
      PRIMARY KEY (business_id, user_id)
    );
    CREATE UNIQUE INDEX business_one_owner ON business_memberships(business_id) WHERE role='owner';
    CREATE INDEX business_memberships_user ON business_memberships(user_id, business_id);

    INSERT INTO business_memberships (business_id, user_id, role)
      SELECT id, owner_id, 'owner' FROM businesses;

    CREATE FUNCTION business_add_owner() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO business_memberships (business_id, user_id, role)
        VALUES (NEW.id, NEW.owner_id, 'owner');
      RETURN NEW;
    END $$;
    CREATE TRIGGER business_add_owner AFTER INSERT ON businesses
      FOR EACH ROW EXECUTE FUNCTION business_add_owner();

    -- La tienda y la membresía se crean en la misma transacción.
    ALTER TABLE businesses ADD CONSTRAINT business_requires_owner
      FOREIGN KEY (id, owner_id) REFERENCES business_memberships(business_id, user_id)
      DEFERRABLE INITIALLY DEFERRED;
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE businesses IN SHARE ROW EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM business_memberships m JOIN businesses b ON b.id=m.business_id
                 WHERE m.role <> 'owner' OR b.owner_id<>m.user_id)
      THEN RAISE EXCEPTION 'Existen membresías adicionales. No se puede revertir.';
      END IF;
    END $$;
    ALTER TABLE businesses DROP CONSTRAINT business_requires_owner;
    DROP TRIGGER business_add_owner ON businesses;
    DROP FUNCTION business_add_owner();
    DROP TABLE business_memberships;
  `);
}
