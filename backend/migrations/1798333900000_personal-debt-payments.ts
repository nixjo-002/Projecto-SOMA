import { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE personal_plans ADD COLUMN partial_paid numeric(12,2) NOT NULL DEFAULT 0 CHECK (partial_paid >= 0);
    ALTER TABLE personal_obligations ADD COLUMN partial_paid numeric(12,2) NOT NULL DEFAULT 0 CHECK (partial_paid >= 0);
    CREATE TABLE personal_debt_payments (
      transaction_id uuid PRIMARY KEY REFERENCES personal_transactions(id) ON DELETE CASCADE,
      plan_id uuid REFERENCES personal_plans(id) ON DELETE CASCADE,
      obligation_id uuid REFERENCES personal_obligations(id) ON DELETE CASCADE,
      due_on date NOT NULL,
      CHECK (num_nonnulls(plan_id, obligation_id) = 1)
    );
    CREATE INDEX personal_debt_plan ON personal_debt_payments(plan_id);
    CREATE INDEX personal_debt_obligation ON personal_debt_payments(obligation_id, due_on);
  `);
}
