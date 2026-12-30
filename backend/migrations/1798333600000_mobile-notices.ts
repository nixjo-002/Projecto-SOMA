import { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE mobile_push_devices (
      subject uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      sid uuid NOT NULL, token text NOT NULL,
      payments boolean NOT NULL, loans boolean NOT NULL,
      registration uuid NOT NULL DEFAULT gen_random_uuid()
    );
    CREATE TABLE mobile_push_queue (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      subject uuid NOT NULL REFERENCES mobile_push_devices(subject) ON DELETE CASCADE,
      registration uuid NOT NULL, club uuid NOT NULL REFERENCES savings_groups(id) ON DELETE CASCADE,
      category text NOT NULL CHECK(category IN ('payments','loans')),
      source_id uuid NOT NULL, state text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), retry_at timestamptz NOT NULL DEFAULT now(),
      attempts integer NOT NULL DEFAULT 0,
      UNIQUE(subject,category,source_id,state)
    );
    CREATE INDEX mobile_push_due ON mobile_push_queue(retry_at);
    CREATE FUNCTION soma_enqueue_notice() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_TABLE_NAME='voucher_allocations' THEN
        IF NEW.amount<=0 THEN RETURN NEW; END IF;
        INSERT INTO mobile_push_queue(subject,registration,club,category,source_id,state)
        SELECT d.subject,d.registration,c.group_id,'payments',NEW.voucher_id,'paid'
        FROM charges c JOIN mobile_push_devices d ON d.subject=c.user_id AND d.payments
        JOIN vouchers v ON v.id=NEW.voucher_id AND v.group_id=c.group_id
        WHERE c.id=NEW.charge_id ON CONFLICT DO NOTHING;
      ELSE
        INSERT INTO mobile_push_queue(subject,registration,club,category,source_id,state)
        SELECT d.subject,d.registration,NEW.group_id,'loans',NEW.id,NEW.status
        FROM mobile_push_devices d WHERE d.subject=NEW.user_id AND d.loans
        ON CONFLICT DO NOTHING;
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER mobile_payment AFTER INSERT ON voucher_allocations
      FOR EACH ROW EXECUTE FUNCTION soma_enqueue_notice();
    CREATE TRIGGER mobile_loan AFTER UPDATE OF status ON loan_requests
      FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('approved','rejected'))
      EXECUTE FUNCTION soma_enqueue_notice();
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(`
    DROP TRIGGER mobile_loan ON loan_requests;
    DROP TRIGGER mobile_payment ON voucher_allocations;
    DROP FUNCTION soma_enqueue_notice();
    DROP TABLE mobile_push_queue, mobile_push_devices;
  `);
}
