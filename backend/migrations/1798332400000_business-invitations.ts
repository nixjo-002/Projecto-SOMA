import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE business_invitations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      recipient uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email text NOT NULL,
      role text NOT NULL CHECK(role IN ('manager','operator','seller')),
      expires timestamptz NOT NULL DEFAULT (now()+interval '7 days'),
      UNIQUE(business_id,recipient)
    );
    CREATE INDEX business_invitation_inbox ON business_invitations(recipient,expires);
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    LOCK TABLE business_invitations IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT FROM business_invitations WHERE expires>now())
      THEN RAISE EXCEPTION 'Hay invitaciones pendientes.'; END IF;
    END $$;
    DROP TABLE business_invitations;
  `);
}
