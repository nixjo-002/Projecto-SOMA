import type { MigrationBuilder } from 'node-pg-migrate';
export async function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE loan_changes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      group_id uuid NOT NULL, loan_id uuid NOT NULL REFERENCES loans(id),
      user_id uuid NOT NULL, requested_by uuid NOT NULL, months int NOT NULL,
      quote jsonb NOT NULL, status text NOT NULL DEFAULT 'pending',
      created_at timestamptz DEFAULT now(), decided_by text, decided_at timestamptz,
      collected_by text, collected_at timestamptz, voucher_id uuid UNIQUE
    );
    CREATE UNIQUE INDEX loan_change_open ON loan_changes(loan_id) WHERE status IN ('pending','approved');
    CREATE FUNCTION undo_loan_payoff() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE item jsonb; saved jsonb;
    BEGIN
      UPDATE loan_changes SET status='reversed' WHERE voucher_id=OLD.id AND status='settled' RETURNING quote INTO saved;
      FOR item IN SELECT jsonb_array_elements(saved->'waive') LOOP
        UPDATE charges SET amount=(item->>'amount')::numeric, interest_waived=false,status='pending',updated_at=now()
          WHERE id=(item->>'id')::uuid AND interest_waived AND amount=0 AND coalesce(paid_amount,0)=0;
        IF NOT FOUND THEN RAISE EXCEPTION 'El interés de la liquidación cambió'; END IF;
      END LOOP;
      RETURN OLD;
    END $$;
    CREATE TRIGGER undo_loan_payoff BEFORE DELETE ON vouchers FOR EACH ROW EXECUTE FUNCTION undo_loan_payoff();
  `);
}
export async function down(pgm: MigrationBuilder) {
  pgm.sql('DROP TRIGGER undo_loan_payoff ON vouchers; DROP FUNCTION undo_loan_payoff(); DROP TABLE loan_changes');
}
