import type { MigrationBuilder } from 'node-pg-migrate';

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    ALTER TABLE whatsapp_receipt_intakes ADD COLUMN false_positive boolean NOT NULL DEFAULT false;
    CREATE TABLE member_login_events (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      signed_in_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX member_login_recent ON member_login_events(user_id, signed_in_at DESC);
    CREATE FUNCTION record_member_login() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.subject = 'admin' OR (TG_OP = 'UPDATE' AND OLD.session_id = NEW.session_id) THEN
        RETURN NEW;
      END IF;
      INSERT INTO member_login_events(user_id) SELECT id FROM users WHERE id::text = NEW.subject;
      DELETE FROM member_login_events WHERE user_id::text = NEW.subject AND signed_in_at < (
        SELECT signed_in_at FROM member_login_events WHERE user_id::text = NEW.subject
        ORDER BY signed_in_at DESC OFFSET 9 LIMIT 1
      );
      RETURN NEW;
    END $$;
    CREATE TRIGGER member_login AFTER INSERT OR UPDATE OF session_id ON auth_active_sessions
      FOR EACH ROW EXECUTE FUNCTION record_member_login();
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    DROP TRIGGER member_login ON auth_active_sessions;
    DROP FUNCTION record_member_login();
    DROP TABLE member_login_events;
    ALTER TABLE whatsapp_receipt_intakes DROP COLUMN false_positive;
  `);
}
